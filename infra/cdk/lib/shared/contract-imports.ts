import { ISubnet, IVpc, Subnet, Vpc } from 'aws-cdk-lib/aws-ec2';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import { stagePath } from './environment';

export interface FoundationNetwork {
  vpc: IVpc;
  appSubnets: ISubnet[];
  dbSubnets: ISubnet[];
}

export function contractValue(scope: Construct, suffix: string): string {
  return StringParameter.valueForStringParameter(scope, stagePath(scope, suffix));
}

export function foundationNetwork(scope: Construct): FoundationNetwork {
  // Network values come from the workops-platform SSM contracts at deploy time.
  const availabilityZones = [
    contractValue(scope, 'foundation/availability-zones/az-1'),
    contractValue(scope, 'foundation/availability-zones/az-2'),
  ];

  return {
    vpc: Vpc.fromVpcAttributes(scope, 'FoundationVpc', {
      availabilityZones,
      vpcCidrBlock: contractValue(scope, 'foundation/vpc-cidr-block'),
      vpcId: contractValue(scope, 'foundation/vpc-id'),
    }),
    appSubnets: [
      foundationSubnet(scope, 'AppSubnetOne', 'app-1'),
      foundationSubnet(scope, 'AppSubnetTwo', 'app-2'),
    ],
    dbSubnets: [
      foundationSubnet(scope, 'DbSubnetOne', 'db-1'),
      foundationSubnet(scope, 'DbSubnetTwo', 'db-2'),
    ],
  };
}

function foundationSubnet(scope: Construct, idPrefix: string, contractName: string): ISubnet {
  return Subnet.fromSubnetAttributes(scope, `Foundation${idPrefix}`, {
    availabilityZone: contractValue(scope, `foundation/subnets/${contractName}/availability-zone`),
    routeTableId: contractValue(scope, `foundation/subnets/${contractName}/route-table-id`),
    subnetId: contractValue(scope, `foundation/subnets/${contractName}/id`),
  });
}
