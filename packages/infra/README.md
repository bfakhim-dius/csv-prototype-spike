# Infrastructure

This library was generated with [@aws/nx-plugin](https://github.com/awslabs/nx-plugin-for-aws/).

## Building

Run `npx nx build @wwpse-anz-coronator/infra [--skip-nx-cache]` to build the application.

## Running unit tests

Run `npx nx test @wwpse-anz-coronator/infra` to execute the unit tests via Vitest.

### Updating snapshots

To update snapshots, run the following command:

`npx nx test @wwpse-anz-coronator/infra --configuration=update-snapshot`

## Run lint

Run `npx nx lint @wwpse-anz-coronator/infra`

### Fixable issues

You can also automatically fix some lint errors by running the following command:

`npx nx lint @wwpse-anz-coronator/infra --configuration=fix`

## Deploy to AWS

### Bootstrap

Run `npx tsx ./packages/infra/src/bootstrap/bootstrap.ts`. The `STAGE` environment variable must be set, along with credentials for the account to bootstrap.

### Deploy all Stacks

Run `npx nx deploy @wwpse-anz-coronator/infra --all`

### Deploy a single Stack

Run `npx nx deploy @wwpse-anz-coronator/infra [stackName]`

### Hotswap deployment

> [!CAUTION]
> Not to be used in production deployments

Use the --hotswap flag with the deploy target to attempt to update your AWS resources directly instead of generating an AWS CloudFormation change set and deploying it. Deployment falls back to AWS CloudFormation deployment if hot swapping is not possible.

Currently hot swapping supports Lambda functions, Step Functions state machines, and Amazon ECS container images. The --hotswap flag also disables rollback (i.e., implies --no-rollback).

Run `npx nx deploy @wwpse-anz-coronator/infra --hotswap --all`

## Cfn Guard Suppressions

There may be instances where you want to suppress certain rules on resources. You can do this in two ways:

### Supress a rule on a given construct

```typescript
import { suppressRule } from ':wwpse-anz-coronator/common-constructs';

...
// suppresses the RULE_NAME for the given construct.
suppressRule(construct, 'RULE_NAME');
```

### Supress a rule on a descendant construct

```typescript
import { suppressRule } from ':wwpse-anz-coronator/common-constructs';

...
// Supresses the RULE_NAME for the construct or any of its descendants if it is an instance of Bucket
suppressRule(construct, 'RULE_NAME', (construct) => construct instanceof Bucket);
```

## Useful links

- [Infra reference docs](TODO)
- [Learn more about NX](https://nx.dev/getting-started/intro)
