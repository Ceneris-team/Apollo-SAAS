# HT-14: AiGateway

The API uses a provider-neutral gateway for text generation. The initial adapter is
Amazon Bedrock Converse; application features do not call a vendor SDK directly.
Bedrock credentials come from the standard AWS credential chain locally and the
API task role in ECS.

## Configuration

Set these variables in the API environment:

| Variable                                          | Purpose                                                                                                                                                   |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_GATEWAY_PROVIDER`                             | Registered adapter name; currently `bedrock`.                                                                                                             |
| `AI_GATEWAY_MODEL_ID`                             | Bedrock foundation model ID.                                                                                                                              |
| `AI_GATEWAY_SCENARIO_MODEL_ID`                    | Optional model ID for decision-scenario generation; when unset, uses `AI_GATEWAY_MODEL_ID`. Set it to the approved Claude Sonnet Bedrock model for HU-27. |
| `AI_GATEWAY_SCENARIO_INPUT_USD_PER_MILLION`       | Sonnet input-token price; required when the scenario model is set.                                                                                        |
| `AI_GATEWAY_SCENARIO_OUTPUT_USD_PER_MILLION`      | Sonnet output-token price; required when the scenario model is set.                                                                                       |
| `AI_GATEWAY_SCENARIO_CACHE_READ_USD_PER_MILLION`  | Sonnet cached-input read price; required when the scenario model is set.                                                                                  |
| `AI_GATEWAY_SCENARIO_CACHE_WRITE_USD_PER_MILLION` | Sonnet cached-input write price; required when the scenario model is set.                                                                                 |
| `AI_GATEWAY_PROMPT_CACHING`                       | Enables supported Bedrock cache points for long reusable prompt prefixes; defaults to `true`.                                                             |
| `AI_GATEWAY_INPUT_USD_PER_MILLION`                | Price for uncached input tokens.                                                                                                                          |
| `AI_GATEWAY_OUTPUT_USD_PER_MILLION`               | Price for output tokens.                                                                                                                                  |
| `AI_GATEWAY_CACHE_READ_USD_PER_MILLION`           | Price for cached input tokens read.                                                                                                                       |
| `AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION`          | Price for cached input tokens written.                                                                                                                    |

Prices are USD per million tokens and must match the configured model and region.
For QA and production, set the corresponding GitHub Environment variables before
deploying. For HU-27, configure `AI_GATEWAY_SCENARIO_MODEL_ID` to the approved Claude
Sonnet model and its four token prices in each environment. Local development uses the
IAM profile or other standard AWS credentials with `bedrock:InvokeModel` permission.

The API rejects generation when the model or any price is missing or invalid. A
model change therefore requires updating its price variables at the same time.

The CDK grants the API task `bedrock:InvokeModel` (and the streaming variant) on the
cross-region inference profiles of the deployment account and on the foundation models
of every region those profiles route to — for `us-east-1` that is `us-east-1`,
`us-east-2` and `us-west-2`. Current Claude models on Bedrock are only reachable through
an inference profile (`us.anthropic.*`), so this is what lets `AI_GATEWAY_MODEL_ID`
change without touching infrastructure. The region groups live in
`REGIONES_PERFIL_INFERENCIA` in `infra/cdk/src/stacks.ts`; add a region there if AWS
extends a profile's routing, otherwise the call fails with `AccessDeniedException`.

## Usage and cost records

Each successful model response is recorded in `usos_ia_modelo` with tenant,
optional training, user, provider, model, operation, input/output/cache tokens,
request ID, and estimated USD cost. Suggestion generation has no training ID yet;
it still records the company and user. The table is protected by tenant row-level
security. Credit accounting remains separate from this monetary usage ledger.

Costs are estimates calculated from the configured per-model prices and Bedrock
usage data; they are not the final AWS invoice. Cached tokens are charged using
their separate configured rates. Failed provider calls have no usage record because
Bedrock does not return token usage for them.

Prompt caching is opt-in by model support in Bedrock. For capsule generation, the
gateway places a cache point after the transcript so a validation-retry request can
reuse that stable, long prefix. Cache hits depend on model compatibility, prompt
length, and Bedrock's cache TTL. The transcript is sent to Bedrock as part of
inference; caching follows the same data-handling boundary. If the selected model
does not support cache points, set `AI_GATEWAY_PROMPT_CACHING=false`.
