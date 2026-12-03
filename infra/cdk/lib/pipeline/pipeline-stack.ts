import { Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import { BuildSpec, Project as CodeBuildProject } from 'aws-cdk-lib/aws-codebuild';
import { DetailType } from 'aws-cdk-lib/aws-codestarnotifications';
import {
  Artifact,
  PipelineNotificationEvents,
  PipelineType,
  Pipeline as CodePipelinePipeline,
} from 'aws-cdk-lib/aws-codepipeline';
import { CodeStarConnectionsSourceAction } from 'aws-cdk-lib/aws-codepipeline-actions';
import { Effect, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { Topic } from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import { CodeBuildStep, CodePipeline, CodePipelineFileSet } from 'aws-cdk-lib/pipelines';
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

interface GitHubRepositoryName {
  owner: string;
  repo: string;
}

export class PipelineStack extends Stack {
  constructor(scope: Construct, id: string, props: PipelineStackProps) {
    super(scope, id, {
      ...props,
      stackName: stackName(scope, 'db-pipeline'),
    });

    const buildEnvironment = createBuildEnvironment();
    // The CodeStar Notifications service-linked role is created by the workops-platform pipeline.
    const artifactBucket = new Bucket(this, 'ArtifactBucket', {
      bucketName: `workops-${props.stage}-db-pipeline-artifacts`,
      encryption: BucketEncryption.S3_MANAGED,
      lifecycleRules: [
        {
          expiration: Duration.days(30),
          noncurrentVersionExpiration: Duration.days(1),
        },
      ],
      removalPolicy: RemovalPolicy.DESTROY,
      versioned: true,
    });
    const notificationTopic = new Topic(this, 'PipelineNotificationTopic', {
      topicName: `workops-${props.stage}-db-pipeline-notifications`,
    });
    notificationTopic.addSubscription(new EmailSubscription(props.notificationEmail));

    const githubRepositoryName = this.parseGitHubRepository(props.githubRepository);
    const sourceArtifact = new Artifact('SourceArtifact');
    const sourceAction = new CodeStarConnectionsSourceAction({
      actionName: 'GitHubSource',
      branch: props.stage,
      connectionArn: props.codeConnectionArn,
      output: sourceArtifact,
      owner: githubRepositoryName.owner,
      repo: githubRepositoryName.repo,
      triggerOnPush: true,
    });

    const codePipeline = new CodePipelinePipeline(this, 'Pipeline', {
      artifactBucket,
      crossAccountKeys: false,
      pipelineName: `workops-${props.stage}-db-pipeline`,
      pipelineType: PipelineType.V2,
      usePipelineRoleForActions: true,
    });
    codePipeline.addStage({
      actions: [sourceAction],
      stageName: 'Source',
    });
    const source = CodePipelineFileSet.fromArtifact(sourceArtifact);

    const pipeline = new CodePipeline(this, 'CdkPipeline', {
      codeBuildDefaults: {
        buildEnvironment,
      },
      codePipeline,
      dockerEnabledForSynth: true,
      pipelineType: PipelineType.V2,
      selfMutation: true,
      synth: new CodeBuildStep('Synth', {
        buildEnvironment,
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
        rolePolicyStatements: [
          new PolicyStatement({
            actions: ['ec2:DescribeAvailabilityZones'],
            effect: Effect.ALLOW,
            resources: ['*'],
          }),
          new PolicyStatement({
            actions: ['cloudformation:ListResources'],
            effect: Effect.ALLOW,
            resources: ['*'],
          }),
        ],
      }),
      usePipelineRoleForActions: true,
    });

    // Flyway runs after DbStack is deployed, inside the VPC through the CodeBuild project DbStack owns.
    pipeline.addStage(new DbStage(this, 'DeployDb'), {
      post: [
        new MigrationActionStep('RunMigration', {
          commitSha: sourceAction.variables.commitId,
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

    codePipeline.notifyOn('PipelineNotifications', notificationTopic, {
      detailType: DetailType.BASIC,
      events: [PipelineNotificationEvents.PIPELINE_EXECUTION_FAILED],
    });
  }

  private parseGitHubRepository(githubRepository: string): GitHubRepositoryName {
    const parts = githubRepository.split('/');
    const owner = parts[0];
    const repo = parts[1];

    if (parts.length !== 2 || !owner || !repo) {
      throw new Error('githubRepository must use owner/repo format');
    }

    return {
      owner,
      repo,
    };
  }
}
