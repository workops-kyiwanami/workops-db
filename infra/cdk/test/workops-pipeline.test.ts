import { Match, Template } from 'aws-cdk-lib/assertions';
import { PipelineStack } from '../lib/pipeline/pipeline-stack';
import {
  createTestApp,
  testCodeConnectionArn,
  testEnv,
  testGitHubRepository,
  testOpsNotificationEmail,
} from './workops-test-fixtures';

describe('WorkOps db pipeline', () => {
  const stage = 'dev';
  const app = createTestApp(stage);
  const pipelineStack = new PipelineStack(app, 'PipelineStack', {
    env: testEnv,
    codeConnectionArn: testCodeConnectionArn,
    githubRepository: testGitHubRepository,
    notificationEmail: testOpsNotificationEmail,
    stage,
  });
  const template = Template.fromStack(pipelineStack);
  const templateText = JSON.stringify(template.toJSON());

  test('reads the dev branch through the existing CodeConnection', () => {
    template.resourceCountIs('AWS::CodeStarConnections::Connection', 0);
    template.hasResourceProperties('AWS::CodePipeline::Pipeline', {
      Name: 'workops-dev-db-pipeline',
      PipelineType: 'V2',
      Stages: Match.arrayWith([
        Match.objectLike({
          Name: 'Source',
          Actions: [
            Match.objectLike({
              Configuration: Match.objectLike({
                BranchName: stage,
                ConnectionArn: testCodeConnectionArn,
                FullRepositoryId: testGitHubRepository,
              }),
            }),
          ],
        }),
      ]),
    });
  });

  test('deploys DbStack and then runs Flyway without approval', () => {
    template.hasResourceProperties('AWS::CodePipeline::Pipeline', {
      Stages: Match.arrayWith([
        Match.objectLike({
          Name: 'DeployDb',
          Actions: Match.arrayWith([
            Match.objectLike({ Name: Match.stringLikeRegexp('workops-dev-db.Deploy') }),
            Match.objectLike({
              Name: 'RunMigration',
              Configuration: Match.objectLike({ ProjectName: 'workops-dev-migration-runner' }),
            }),
          ]),
        }),
      ]),
    });
    expect(templateText).not.toContain('ManualApproval');
  });

  test('runs Gitleaks before synth and drops CodeArtifact', () => {
    template.hasResourceProperties('AWS::CodeBuild::Project', {
      Source: Match.objectLike({
        BuildSpec: Match.stringLikeRegexp(
          'gitleaks:v8.30.1 dir /repo[\\s\\S]*npm run test[\\s\\S]*npm run lint[\\s\\S]*npx cdk synth',
        ),
      }),
    });
    expect(templateText).not.toContain('codeartifact');
  });

  test('notifies pipeline failures by email without creating the service-linked role', () => {
    template.resourceCountIs('AWS::IAM::ServiceLinkedRole', 0);
    template.hasResourceProperties('AWS::SNS::Subscription', {
      Endpoint: testOpsNotificationEmail,
      Protocol: 'email',
    });
    template.hasResourceProperties('AWS::CodeStarNotifications::NotificationRule', {
      EventTypeIds: ['codepipeline-pipeline-pipeline-execution-failed'],
    });
  });
});
