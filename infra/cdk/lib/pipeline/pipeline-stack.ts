import { Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import { BuildSpec, Project as CodeBuildProject } from 'aws-cdk-lib/aws-codebuild';
import { DetailType } from 'aws-cdk-lib/aws-codestarnotifications';
import { PipelineNotificationEvents } from 'aws-cdk-lib/aws-codepipeline';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { Topic } from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import { CodeBuildStep, CodePipeline, CodePipelineSource } from 'aws-cdk-lib/pipelines';
import { Construct } from 'constructs';
import { stackName } from '../shared/environment';
import { createBuildEnvironment, gitleaksCommand } from './pipeline-build-steps';
import { DbStage } from './pipeline-deploy-stages';
import { MigrationActionStep } from './pipeline-migration-action-step';

export interface PipelineStackProps extends StackProps {
  stage: string;
  githubRepository: string;
  notificationEmail: string;
  codeConnectionArn: string;
}

export class PipelineStack extends Stack {
  constructor(scope: Construct, id: string, props: PipelineStackProps) {
    super(scope, id, {
      ...props,
      stackName: stackName(scope, 'db-pipeline'),
    });

    // The Flyway CodeBuild project in DbStack reads the source artifact from this bucket by name.
    const artifactBucket = new Bucket(this, 'ArtifactBucket', {
      autoDeleteObjects: true,
      bucketName: `workops-${props.stage}-db-pipeline-artifacts`,
      encryption: BucketEncryption.S3_MANAGED,
      lifecycleRules: [{ expiration: Duration.days(30) }],
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const logGroup = new LogGroup(this, 'PipelineLogGroup', {
      removalPolicy: RemovalPolicy.DESTROY,
      retention: RetentionDays.ONE_WEEK,
    });
    const notificationTopic = new Topic(this, 'PipelineNotificationTopic', {
      topicName: `workops-${props.stage}-db-pipeline-notifications`,
    });
    notificationTopic.addSubscription(new EmailSubscription(props.notificationEmail));

    const source = CodePipelineSource.connection(props.githubRepository, props.stage, {
      connectionArn: props.codeConnectionArn,
      triggerOnPush: true,
    });

    const pipeline = new CodePipeline(this, 'CdkPipeline', {
      artifactBucket,
      codeBuildDefaults: {
        buildEnvironment: createBuildEnvironment(),
        logging: { cloudWatch: { logGroup } },
      },
      pipelineName: `workops-${props.stage}-db-pipeline`,
      selfMutation: true,
      synth: new CodeBuildStep('Synth', {
        commands: [
          gitleaksCommand(),
          'cd infra/cdk',
          'npm ci',
          'npm run build',
          'npm run test',
          'npm run lint',
          'npx cdk synth',
        ],
        env: {
          GITHUB_REPOSITORY: props.githubRepository,
          WORKOPS_CODECONNECTION_ARN: props.codeConnectionArn,
          WORKOPS_OPS_NOTIFICATION_EMAIL: props.notificationEmail,
          WORKOPS_SOURCE_BRANCH: props.stage,
        },
        input: source,
        partialBuildSpec: BuildSpec.fromObject({
          phases: {
            install: {
              'runtime-versions': {
                nodejs: 24,
              },
            },
          },
          version: '0.2',
        }),
        primaryOutputDirectory: 'infra/cdk/cdk.out',
      }),
    });

    // Flyway runs after DbStack is deployed, inside the VPC through the CodeBuild project DbStack owns.
    pipeline.addStage(new DbStage(this, 'DeployDb'), {
      post: [
        new MigrationActionStep('RunMigration', {
          input: source,
          project: CodeBuildProject.fromProjectName(
            this,
            'MigrationCodeBuildProjectReference',
            `workops-${props.stage}-migration-runner`,
          ),
        }),
      ],
    });
    pipeline.buildPipeline();

    pipeline.pipeline.notifyOn('PipelineNotifications', notificationTopic, {
      detailType: DetailType.BASIC,
      events: [PipelineNotificationEvents.PIPELINE_EXECUTION_FAILED],
      // Notification rule names are unique per account, so each repository names its own rule.
      notificationRuleName: `workops-${props.stage}-db-pipeline-failed`,
    });
  }
}
