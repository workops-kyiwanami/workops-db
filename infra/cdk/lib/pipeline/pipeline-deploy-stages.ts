import { Stack, Stage } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { DbStack } from '../db/db-stack';

export class DbStage extends Stage {
  public readonly dbStack: DbStack;

  constructor(scope: Construct, id: string) {
    super(scope, id, {
      env: {
        account: Stack.of(scope).account,
        region: Stack.of(scope).region,
      },
    });

    this.dbStack = new DbStack(this, 'DbStack', {});
  }
}
