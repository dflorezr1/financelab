COMPOSE = sudo docker compose --env-file .env -f infra/compose.yaml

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