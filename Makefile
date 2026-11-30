COMPOSE = sudo docker compose --env-file .env -f infra/compose.yaml
TEST_DOCKER ?= sudo -A docker
POSTGRES_TEST_IMAGE ?= postgres:16-alpine

.PHONY: up build stop status logs restart test-backend test-backend-postgres test-api test-integration check-backend

up:
	$(COMPOSE) up -d

build:
	$(COMPOSE) up -d --build

stop:
	$(COMPOSE) stop

status:
	$(COMPOSE) ps

logs:
	$(COMPOSE) logs -f

restart:
	$(COMPOSE) restart

test-backend:
	cd backend && uv run pytest

test-backend-postgres: test-integration

test-api:
	test -n "$$FINANCELAB_TEST_DATABASE_URL" || (echo "Set FINANCELAB_TEST_DATABASE_URL to a dedicated PostgreSQL test database." && exit 1)
	cd backend && uv run pytest tests/integration/test_api_postgres.py

test-integration:
	@set -eu; \
	container="financelab-test-db-$$$$"; \
	cleanup() { $(TEST_DOCKER) rm -f "$$container" >/dev/null 2>&1 || true; }; \
	trap cleanup EXIT; \
	trap 'cleanup; exit 130' INT; \
	trap 'cleanup; exit 143' TERM; \
	$(TEST_DOCKER) run --detach --rm --name "$$container" \
		--env POSTGRES_USER=financelab_test \
		--env POSTGRES_PASSWORD=financelab_test \
		--env POSTGRES_DB=financelab_test \
		--publish 127.0.0.1::5432 "$(POSTGRES_TEST_IMAGE)" >/dev/null; \
	attempts=0; \
	port=""; \
	until [ -n "$$port" ]; do \
		port="$$($(TEST_DOCKER) port "$$container" 5432/tcp | sed 's/.*://')"; \
		attempts=$$((attempts + 1)); \
		if [ -n "$$port" ]; then break; fi; \
		if [ "$$attempts" -ge 30 ]; then \
			$(TEST_DOCKER) logs "$$container"; \
			echo "Timed out waiting for the temporary PostgreSQL port." >&2; \
			exit 1; \
		fi; \
		sleep 1; \
	done; \
	attempts=0; \
	until $(TEST_DOCKER) exec "$$container" pg_isready -q \
		-U financelab_test -d financelab_test >/dev/null 2>&1; do \
		attempts=$$((attempts + 1)); \
		if [ "$$attempts" -ge 60 ]; then \
			$(TEST_DOCKER) logs "$$container"; \
			echo "Timed out waiting for temporary PostgreSQL readiness." >&2; \
			exit 1; \
		fi; \
		sleep 1; \
	done; \
	test_url="postgresql+psycopg://financelab_test:financelab_test@127.0.0.1:$$port/financelab_test"; \
	app_url="postgresql+psycopg://unused:unused@127.0.0.1:1/financelab_unused"; \
	if command -v uv >/dev/null 2>&1; then \
		(cd backend && FINANCELAB_DATABASE_URL="$$test_url" uv run alembic upgrade head); \
		(cd backend && FINANCELAB_DATABASE_URL="$$test_url" uv run alembic check); \
		(cd backend && FINANCELAB_DATABASE_URL="$$app_url" FINANCELAB_TEST_DATABASE_URL="$$test_url" uv run pytest); \
	else \
		(cd backend && FINANCELAB_DATABASE_URL="$$test_url" .venv/bin/alembic upgrade head); \
		(cd backend && FINANCELAB_DATABASE_URL="$$test_url" .venv/bin/alembic check); \
		(cd backend && FINANCELAB_DATABASE_URL="$$app_url" FINANCELAB_TEST_DATABASE_URL="$$test_url" .venv/bin/pytest); \
	fi

check-backend: test-backend
	cd backend && uv run ruff check app tests
	cd backend && uv run pyright
