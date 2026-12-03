import { Match, Template } from 'aws-cdk-lib/assertions';
import { DbStack } from '../lib/db/db-stack';
import { createTestApp, testEnv } from './workops-test-fixtures';

describe('WorkOps DbStack', () => {
  const app = createTestApp('dev');
  const stack = new DbStack(app, 'DbStack', { env: testEnv });
  const template = Template.fromStack(stack);
  const resources = template.toJSON().Resources as Record<string, { Type: string; Properties: Record<string, unknown> }>;
  const logicalIdOf = (groupName: string): string => {
    const entry = Object.entries(resources).find(
      ([, resource]) => resource.Type === 'AWS::EC2::SecurityGroup' && resource.Properties.GroupName === groupName,
    );
    if (!entry) {
      throw new Error(`${groupName} is not defined`);
    }
    return entry[0];
  };

  test('creates a small Single-AZ MySQL instance with IAM DB authentication', () => {
    template.hasResourceProperties('AWS::RDS::DBInstance', {
      DBInstanceClass: 'db.t4g.small',
      EnableIAMDatabaseAuthentication: true,
      Engine: 'mysql',
      MultiAZ: false,
      PubliclyAccessible: false,
    });
  });

  test('lets the migration CodeBuild reach MySQL through the DB security group', () => {
    template.hasResourceProperties('AWS::EC2::SecurityGroupIngress', {
      FromPort: 3306,
      GroupId: { 'Fn::GetAtt': [logicalIdOf('workops-dev-db-sg'), 'GroupId'] },
      SourceSecurityGroupId: { 'Fn::GetAtt': [logicalIdOf('workops-dev-migration-sg'), 'GroupId'] },
    });
  });

  test('runs Flyway on ARM CodeBuild inside the VPC with the DB URL passed directly', () => {
    template.hasResourceProperties('AWS::CodeBuild::Project', {
      Name: 'workops-dev-migration-runner',
      Environment: Match.objectLike({
        Type: 'ARM_CONTAINER',
        EnvironmentVariables: Match.arrayWith([
          Match.objectLike({ Name: 'WORKOPS_DB_URL', Type: 'PLAINTEXT' }),
        ]),
      }),
      Source: Match.objectLike({
        BuildSpec: Match.stringLikeRegexp('mvn -Pdev flyway:migrate'),
      }),
      VpcConfig: Match.anyValue(),
    });
  });

  test('publishes exactly the contracts that workops-web reads', () => {
    const parameterNames = [
      'db/endpoint-address',
      'db/name',
      'db/port',
      'db/instance-resource-id',
      'db/security-group-id',
    ];
    template.resourceCountIs('AWS::SSM::Parameter', parameterNames.length);
    for (const name of parameterNames) {
      template.hasResourceProperties('AWS::SSM::Parameter', { Name: `/workops/dev/${name}` });
    }
  });
});
