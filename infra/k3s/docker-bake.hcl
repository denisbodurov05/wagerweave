variable "IMAGE_PREFIX" {
  default = "wagerweave"
}

variable "IMAGE_TAG" {
  default = "dev"
}

variable "IMAGE_PLATFORMS" {
  default = "linux/arm64"
}

group "default" {
  targets = ["landing", "client", "backoffice", "rgs", "engines"]
}

group "backoffice" {
  targets = ["backoffice-web", "backoffice-api"]
}

target "_app" {
  context   = "."
  platforms = split(",", IMAGE_PLATFORMS)
}

target "landing" {
  inherits   = ["_app"]
  dockerfile = "infra/deploy/Dockerfile.client"
  target     = "landing"
  args = {
    NEXT_PUBLIC_DEMO_GAME_URL = "/demo-game"
  }
  tags = ["${IMAGE_PREFIX}/landing:${IMAGE_TAG}"]
}

target "client" {
  inherits   = ["_app"]
  dockerfile = "infra/deploy/Dockerfile.client"
  target     = "client"
  tags       = ["${IMAGE_PREFIX}/client:${IMAGE_TAG}"]
}

target "backoffice-web" {
  inherits   = ["_app"]
  dockerfile = "infra/deploy/Dockerfile.client"
  target     = "backoffice"
  tags       = ["${IMAGE_PREFIX}/backoffice-web:${IMAGE_TAG}"]
}

target "backoffice-api" {
  inherits   = ["_app"]
  dockerfile = "infra/deploy/Dockerfile.backoffice-api"
  tags       = ["${IMAGE_PREFIX}/backoffice-api:${IMAGE_TAG}"]
}

target "rgs" {
  inherits   = ["_app"]
  dockerfile = "infra/deploy/Dockerfile.rgs"
  args = {
    MAVEN_SKIP_TESTS = "true"
  }
  tags       = ["${IMAGE_PREFIX}/rgs:${IMAGE_TAG}"]
}

target "engines" {
  matrix = {
    game = ["tumble", "plinko", "mines", "spire", "blackjack", "hilo", "wheel", "shell"]
  }
  name       = "${game}-engine"
  inherits   = ["_app"]
  dockerfile = "infra/deploy/Dockerfile.engine"
  args = {
    GAME = game
  }
  tags = ["${IMAGE_PREFIX}/${game}-engine:${IMAGE_TAG}"]
}
