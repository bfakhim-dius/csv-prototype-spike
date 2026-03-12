import { RemovalPolicy } from 'aws-cdk-lib';
import type { Configuration } from '../config-type.js';

export const config: Configuration = {
  region: 'ap-southeast-2',
  isDevelopmentEnv: true,
  removalPolicy: RemovalPolicy.DESTROY,
  ava: false,
  wafIpListEnabled: false,
  allowedIpList: [],
  dependentWorkflows: true,
  vpcId: 'vpc-03ac2ff316992161e',
  vpcSubnetIds: ['subnet-0b457a2655634b12f', 'subnet-0d54514755f72431d', 'subnet-0e20bce9e49613470'],
  apiGatewayVpcEndpointId: 'vpce-05b7e8b11e4211e02',
};
