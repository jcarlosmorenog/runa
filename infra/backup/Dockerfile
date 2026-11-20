# Nightly backup Lambda (ADR-0006): Node 22 + pg_dump/psql 17 (must match Runa Prod's Postgres
# major) + age. arm64. AWS SDK v3 ships in the base image, so there are no npm dependencies.
FROM public.ecr.aws/lambda/nodejs:22

ARG AGE_VERSION=1.3.2
# GitHub's published digest for age-v1.3.2-linux-arm64.tar.gz.
ARG AGE_SHA256=6b8dc4333c53a5a57c9e5834e3a48f92605d7154014cd07269ff3327db5d37f4

RUN dnf install -y postgresql17 tar gzip && dnf clean all \
  && curl -fsSL -o /tmp/age.tgz \
    "https://github.com/FiloSottile/age/releases/download/v${AGE_VERSION}/age-v${AGE_VERSION}-linux-arm64.tar.gz" \
  && echo "${AGE_SHA256}  /tmp/age.tgz" | sha256sum -c - \
  && tar -xzf /tmp/age.tgz -C /tmp \
  && mv /tmp/age/age /usr/local/bin/age \
  && rm -rf /tmp/age /tmp/age.tgz

COPY src/ ${LAMBDA_TASK_ROOT}/

CMD ["handler.handler"]
