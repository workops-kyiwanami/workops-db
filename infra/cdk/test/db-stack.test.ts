import { Match, Template } from 'aws-cdk-lib/assertions';
import { DbStack } from '../lib/db/db-stack';
import { createTestApp, testEnv } from './workops-test-fixtures';

describe('WorkOps DbStack', () => {
  const app = createTestApp('dev');
  const stack = new DbStack(app, 'DbStack', { env: testEnv });
  const template = Template.fromStack(stack);

  test('creates a small Single-AZ MySQL instance with IAM DB authentication', () => {
    template.hasResourceProperties('AWS::RDS::DBInstance', {
      DBInstanceClass: 'db.t4g.small',
      EnableIAMDatabaseAuthentication: true,
      Engine: 'mysql',
      MultiAZ: false,
      PubliclyAccessible: false,
    });
  });

  test('owns the DB, migration and CloudShell security groups and only lets migration reach MySQL', () => {
    template.resourceCountIs('AWS::EC2::SecurityGroup', 3);
    for (const name of ['workops-dev-db-sg', 'workops-dev-migration-sg', 'workops-dev-rds-console-cloudshell-sg']) {
      template.hasResourceProperties('AWS::EC2::SecurityGroup', { GroupName: name });
    }
    template.resourceCountIs('AWS::EC2::SecurityGroupIngress', 2);
    template.hasResourceProperties('AWS::EC2::SecurityGroupIngress', {
      Description: 'Allow WorkOps migration CodeBuild to reach MySQL',
      FromPort: 3306,
    });
  });

  test('runs Flyway on ARM CodeBuild inside the VPC without CodeArtifact', () => {
    template.hasResourceProperties('AWS::CodeBuild::Project', {
      Name: 'workops-dev-migration-runner',
      Environment: Match.objectLike({ Type: 'ARM_CONTAINER' }),
      Source: Match.objectLike({
        BuildSpec: Match.stringLikeRegexp('mvn -Pdev flyway:migrate'),
      }),
      VpcConfig: Match.anyValue(),
    });
    expect(JSON.stringify(template.toJSON())).not.toContain('codeartifact');
  });

  test('publishes the contracts that workops-web reads', () => {
    for (const name of [
      'db/url',
      'db/endpoint-address',
      'db/name',
      'db/port',
      'db/instance-resource-id',
      'foundation/security-groups/db-sg-id',
    ]) {
      template.hasResourceProperties('AWS::SSM::Parameter', { Name: `/workops/dev/${name}` });
    }
  });
});
