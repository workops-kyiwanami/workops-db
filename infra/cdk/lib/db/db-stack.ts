import { Aws, CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import {
  BuildEnvironmentVariableType,
  BuildSpec,
  ComputeType,
  LinuxArmBuildImage,
  PipelineProject,
} from 'aws-cdk-lib/aws-codebuild';
import { InstanceClass, InstanceSize, InstanceType, Port, SecurityGroup } from 'aws-cdk-lib/aws-ec2';
import { Effect, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import {
  Credentials,
  DatabaseInstance,
  DatabaseInstanceEngine,
  MysqlEngineVersion,
  StorageType,
  SubnetGroup,
} from 'aws-cdk-lib/aws-rds';
import { Construct } from 'constructs';
import { foundationNetwork } from '../shared/contract-imports';
import { readStage, stackName, stagePath } from '../shared/environment';
import { createParameter } from '../shared/ssm-parameters';

export class DbStack extends Stack {
  public readonly instance: DatabaseInstance;
  public readonly migrationProject: PipelineProject;

  constructor(scope: Construct, id: string, props: StackProps) {
    const stage = readStage(scope);
    super(scope, id, {
      ...props,
      stackName: stackName(scope, 'db'),
    });

    const network = foundationNetwork(this);
    const databaseName = 'workops';
    const databasePort = '3306';

    // The database subnet group keeps the RDS placement fixed to isolated DB subnets.
    const subnetGroup = new SubnetGroup(this, 'DbSubnetGroup', {
      description: 'WorkOps database isolated subnets',
      subnetGroupName: `workops-${stage}-db-subnet-group`,
      vpc: network.vpc,
      vpcSubnets: {
        subnets: network.dbSubnets,
      },
    });

    // Inbound rules from app tasks are added by the stacks that own those tasks.
    const dbSecurityGroup = new SecurityGroup(this, 'DbSecurityGroup', {
      description: 'WorkOps RDS security group',
      securityGroupName: `workops-${stage}-db-sg`,
      vpc: network.vpc,
    });
    const migrationSecurityGroup = new SecurityGroup(this, 'MigrationSecurityGroup', {
      description: 'WorkOps Flyway CodeBuild security group',
      securityGroupName: `workops-${stage}-migration-sg`,
      vpc: network.vpc,
    });
    dbSecurityGroup.addIngressRule(
      migrationSecurityGroup,
      Port.tcp(3306),
      'Allow WorkOps migration CodeBuild to reach MySQL',
    );

    // RDS Console integrated CloudShell attaches the DB security groups to its VPC environment.
    const rdsConsoleCloudShellSecurityGroup = new SecurityGroup(
      this,
      'RdsConsoleCloudShellSecurityGroup',
      {
        allowAllOutbound: false,
        description: 'WorkOps RDS Console CloudShell VPC security group',
        securityGroupName: `workops-${stage}-rds-console-cloudshell-sg`,
        vpc: network.vpc,
      },
    );
    rdsConsoleCloudShellSecurityGroup.addEgressRule(
      rdsConsoleCloudShellSecurityGroup,
      Port.tcp(3306),
      'Allow RDS Console CloudShell VPC environment to reach MySQL',
    );
    rdsConsoleCloudShellSecurityGroup.addIngressRule(
      rdsConsoleCloudShellSecurityGroup,
      Port.tcp(3306),
      'Allow RDS Console CloudShell VPC environment to reach MySQL',
    );

    // Apps connect with IAM DB authentication; the master user is only for Flyway and user creation.
    this.instance = new DatabaseInstance(this, 'Database', {
      allocatedStorage: 20,
      backupRetention: Duration.days(1),
      credentials: Credentials.fromGeneratedSecret('workops_admin', {
        secretName: stagePath(this, 'db/master'),
      }),
      databaseName,
      deletionProtection: false,
      engine: DatabaseInstanceEngine.mysql({
        version: MysqlEngineVersion.VER_8_4_9,
      }),
      iamAuthentication: true,
      instanceIdentifier: `workops-${stage}-db`,
      instanceType: InstanceType.of(InstanceClass.T4G, InstanceSize.SMALL),
      multiAz: false,
      publiclyAccessible: false,
      removalPolicy: RemovalPolicy.DESTROY,
      securityGroups: [dbSecurityGroup, rdsConsoleCloudShellSecurityGroup],
      storageEncrypted: true,
      storageType: StorageType.GP2,
      subnetGroup,
      vpc: network.vpc,
      vpcSubnets: {
        subnets: network.dbSubnets,
      },
    });
    const masterSecret = this.instance.secret;
    if (!masterSecret) {
      throw new Error('RDS master secret is required');
    }
    const instanceResourceId = this.instance.instanceResourceId;
    if (!instanceResourceId) {
      throw new Error('RDS instance resource ID is required');
    }

    const dbUrlParameter = createParameter(
      this,
      'DbUrlParameter',
      'db/url',
      `jdbc:mysql://${this.instance.dbInstanceEndpointAddress}:${databasePort}/${databaseName}?useSSL=true&serverTimezone=Asia/Tokyo`,
    );
    createParameter(
      this,
      'DbEndpointAddressParameter',
      'db/endpoint-address',
      this.instance.dbInstanceEndpointAddress,
    );
    createParameter(this, 'DbNameParameter', 'db/name', databaseName);
    createParameter(this, 'DbPortParameter', 'db/port', databasePort);
    createParameter(
      this,
      'DbInstanceResourceIdParameter',
      'db/instance-resource-id',
      instanceResourceId,
    );
    createParameter(
      this,
      'DbSecurityGroupIdParameter',
      'foundation/security-groups/db-sg-id',
      dbSecurityGroup.securityGroupId,
    );

    const migrationLogGroup = new LogGroup(this, 'MigrationLogGroup', {
      logGroupName: stagePath(this, 'migration'),
      removalPolicy: RemovalPolicy.DESTROY,
      retention: RetentionDays.ONE_WEEK,
    });
    // The pipeline runs this project after the DbStack deploy with the pipeline source artifact.
    this.migrationProject = new PipelineProject(this, 'MigrationCodeBuildProject', {
      projectName: `workops-${stage}-migration-runner`,
      buildSpec: BuildSpec.fromObject({
        phases: {
          install: {
            'runtime-versions': {
              java: 'corretto25',
            },
          },
          build: {
            commands: ['cd db', 'mvn -Pdev flyway:migrate'],
          },
        },
        version: '0.2',
      }),
      environment: {
        buildImage: LinuxArmBuildImage.AMAZON_LINUX_2023_STANDARD_3_0,
        computeType: ComputeType.SMALL,
        privileged: false,
        environmentVariables: {
          WORKOPS_DB_PASSWORD: {
            type: BuildEnvironmentVariableType.SECRETS_MANAGER,
            value: `${masterSecret.secretArn}:password`,
          },
          WORKOPS_DB_URL: {
            type: BuildEnvironmentVariableType.PARAMETER_STORE,
            value: dbUrlParameter.parameterName,
          },
          WORKOPS_DB_USERNAME: {
            type: BuildEnvironmentVariableType.SECRETS_MANAGER,
            value: `${masterSecret.secretArn}:username`,
          },
        },
      },
      logging: {
        cloudWatch: {
          logGroup: migrationLogGroup,
          prefix: 'migration',
        },
      },
      securityGroups: [migrationSecurityGroup],
      subnetSelection: {
        subnets: network.appSubnets,
      },
      timeout: Duration.minutes(30),
      vpc: network.vpc,
    });
    dbUrlParameter.grantRead(this.migrationProject);
    masterSecret.grantRead(this.migrationProject);
    this.migrationProject.addToRolePolicy(
      new PolicyStatement({
        actions: ['s3:GetBucket*', 's3:GetObject*', 's3:List*'],
        effect: Effect.ALLOW,
        resources: [
          `arn:${Aws.PARTITION}:s3:::workops-${stage}-db-pipeline-artifacts`,
          `arn:${Aws.PARTITION}:s3:::workops-${stage}-db-pipeline-artifacts/*`,
        ],
      }),
    );

    new CfnOutput(this, 'rdsConsoleCloudShellSecurityGroupId', {
      value: rdsConsoleCloudShellSecurityGroup.securityGroupId,
    });
  }
}
