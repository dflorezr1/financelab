DOCKER ?= sudo docker
COMPOSE = $(DOCKER) compose --env-file .env -f infra/compose.yaml

.PHONY: up build stop down status logs restart db create-user

up:
	$(COMPOSE) up -d

build:
	$(COMPOSE) up -d --build

stop:
	$(COMPOSE) stop

down:
	$(COMPOSE) down

status:
	$(COMPOSE) ps

logs:
	$(COMPOSE) logs -f

restart:
	$(COMPOSE) restart

db:
	$(COMPOSE) exec postgres sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

create-user:
	$(COMPOSE) exec backend uv run --no-sync python -m app.features.users.cli
