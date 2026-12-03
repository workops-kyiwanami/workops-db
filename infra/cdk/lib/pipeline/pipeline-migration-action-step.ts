import { IProject } from 'aws-cdk-lib/aws-codebuild';
import { IStage as CodePipelineStage } from 'aws-cdk-lib/aws-codepipeline';
import { CodeBuildAction } from 'aws-cdk-lib/aws-codepipeline-actions';
import {
  CodePipelineActionFactoryResult,
  FileSet,
  IFileSetProducer,
  ICodePipelineActionFactory,
  ProduceActionOptions,
  Step,
} from 'aws-cdk-lib/pipelines';

interface MigrationActionStepProps {
  input: IFileSetProducer;
  project: IProject;
}

export class MigrationActionStep extends Step implements ICodePipelineActionFactory {
  private readonly input: FileSet;
  private readonly project: IProject;

  constructor(id: string, props: MigrationActionStepProps) {
    super(id);

    const input = props.input.primaryOutput;
    if (!input) {
      throw new Error('MigrationActionStep requires an input that produces files');
    }
    this.input = input;
    this.project = props.project;
    this.addDependencyFileSet(input);
  }

  public produceAction(
    stage: CodePipelineStage,
    options: ProduceActionOptions,
  ): CodePipelineActionFactoryResult {
    // The migration project is created in the target stage, but this action receives the pipeline source artifact directly.
    stage.addAction(
      new CodeBuildAction({
        actionName: options.actionName,
        input: options.artifacts.toCodePipeline(this.input),
        project: this.project,
        runOrder: options.runOrder,
        variablesNamespace: options.variablesNamespace,
      }),
    );

    return {
      runOrdersConsumed: 1,
    };
  }
}
