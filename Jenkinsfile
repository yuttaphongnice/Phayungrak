// Phayungrak Frontend CI/CD Pipeline
// Branch : main only
// Vault  : phayungrak/data/production/frontend (/v1/phayungrak/data/production/frontend)
// Port   : 13001

pipeline {
    agent any

    environment {
        VAULT_ADDR    = "https://Vault:8200"
        VAULT_RESOLVE = "Vault:8200:127.0.0.1"
        VAULT_CACERT  = credentials('VAULT_CACERT')
        VAULT_MOUNT   = "phayungrak"
        VAULT_PATH    = "production/frontend"

        // BuildKit configuration
        DOCKER_BUILDKIT          = "1"
        COMPOSE_DOCKER_CLI_BUILD = "1"

        COMPOSE_FILE_PATH = "docker-compose.yml"
        COMPOSE_PROJECT   = "phayungrak"
        TAG               = "latest"
        WEB_HEALTH_URL    = "http://127.0.0.1:13001"

        REGISTRY = ""
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Resolve & Validate Branch') {
            steps {
                script {
                    // Multibranch sets BRANCH_NAME; plain pipeline sets GIT_BRANCH
                    def branch = env.BRANCH_NAME ?: env.GIT_BRANCH ?: sh(
                        script: 'git rev-parse --abbrev-ref HEAD',
                        returnStdout: true
                    ).trim()

                    branch = branch.replaceFirst(/^(refs\/heads\/|refs\/remotes\/)?origin\//, '')
                    env.GIT_BRANCH_RESOLVED = branch

                    if (branch != 'main') {
                        error("Pipeline is configured for 'main' branch only. Current branch is '${branch}'. Aborting.")
                    }

                    echo """
                    ===== Phayungrak Pipeline =====
                    Branch       : ${env.GIT_BRANCH_RESOLVED}
                    Compose file : ${env.COMPOSE_FILE_PATH}
                    Project      : ${env.COMPOSE_PROJECT}
                    Vault URL    : ${env.VAULT_ADDR}/v1/${env.VAULT_MOUNT}/data/${env.VAULT_PATH}
                    Health URL   : ${env.WEB_HEALTH_URL}
                    Image tag    : ${env.TAG}
                    ===============================
                    """.stripIndent()
                }
            }
        }

        stage('Fetch Secrets from Vault') {
            steps {
                withCredentials([string(credentialsId: 'VAULT_TOKEN', variable: 'VAULT_TOKEN')]) {
                    sh '''
                        set -e
                        umask 077   # env files must stay readable only by jenkins

                        if [ ! -r "$VAULT_CACERT" ]; then
                            echo "ERROR: cannot read CA cert at $VAULT_CACERT"
                            exit 1
                        fi

                        _resp="$WORKSPACE/vault_frontend.json"
                        _dest="$WORKSPACE/.env"

                        echo "Fetching secrets from Vault: /v1/$VAULT_MOUNT/data/$VAULT_PATH"

                        curl -fsS --cacert "$VAULT_CACERT" --resolve "$VAULT_RESOLVE" \
                            -H "X-Vault-Token: $VAULT_TOKEN" \
                            "$VAULT_ADDR/v1/$VAULT_MOUNT/data/$VAULT_PATH" > "$_resp"

                        # Accept both KV v1 and KV v2 payload shapes.
                        jq -e '((.data.data // .data // {}) | type) == "object"' "$_resp" >/dev/null || {
                            echo "ERROR: unexpected Vault payload at $VAULT_MOUNT/data/$VAULT_PATH"
                            sed -E 's/(X-Vault-Token:|token=|password=)[^[:space:]]+/\\1[REDACTED]/g' "$_resp"
                            exit 1
                        }

                        jq -r '((.data.data // .data // {}) | to_entries[] | (.key + "=" + (.value|tostring)))' \
                            "$_resp" > "$_dest"

                        [ -s "$_dest" ] || { echo "ERROR: $_dest is empty after parsing Vault payload"; exit 1; }

                        # Append TAG / REGISTRY if configured
                        echo "TAG=$TAG" >> "$_dest"
                        if [ -n "$REGISTRY" ]; then
                            echo "REGISTRY=$REGISTRY" >> "$_dest"
                        fi

                        echo "--- $_dest keys (values hidden) ---"
                        grep -oE '^[A-Za-z_][A-Za-z0-9_]*=' "$_dest"

                        rm -f "$_resp"
                    '''
                }
            }
        }

        stage('Build') {
            steps {
                sh 'docker compose -p "$COMPOSE_PROJECT" -f "$COMPOSE_FILE_PATH" build'
            }
        }

        stage('Push') {
            when { expression { env.REGISTRY?.trim() } }
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'REGISTRY_CREDENTIALS',
                    usernameVariable: 'REG_USER',
                    passwordVariable: 'REG_PASS'
                )]) {
                    sh '''
                        echo "$REG_PASS" | docker login "$(echo "$REGISTRY" | cut -d/ -f1)" -u "$REG_USER" --password-stdin
                        docker compose -p "$COMPOSE_PROJECT" -f "$COMPOSE_FILE_PATH" push
                        docker logout "$(echo "$REGISTRY" | cut -d/ -f1)"
                    '''
                }
            }
        }

        stage('Deploy') {
            steps {
                sh '''
                    set -e
                    if [ -n "$REGISTRY" ]; then
                        docker compose -p "$COMPOSE_PROJECT" -f "$COMPOSE_FILE_PATH" pull
                    fi
                    docker compose -p "$COMPOSE_PROJECT" -f "$COMPOSE_FILE_PATH" up -d --remove-orphans

                    # The previous release's images are now untagged and unused.
                    docker image prune -f

                    # Limit BuildKit cache
                    docker builder prune -f --keep-storage 2GB || true
                '''
            }
        }

        stage('Health Check') {
            steps {
                script {
                    retry(10) {
                        sleep(5)
                        def web = sh(
                            script: 'curl -sf "$WEB_HEALTH_URL" -o /dev/null -w \'%{http_code}\'',
                            returnStdout: true
                        ).trim()
                        if (web != '200') {
                            error("Web health check failed on $WEB_HEALTH_URL — HTTP ${web}")
                        }

                        echo "Health check passed — Web HTTP ${web}"
                    }
                }
            }
        }

        stage('Verify') {
            steps {
                sh '''
                    echo "===== Container Status ====="
                    docker compose -p "$COMPOSE_PROJECT" -f "$COMPOSE_FILE_PATH" \
                        ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}"
                '''
            }
        }
    }

    post {
        success {
            echo "Pipeline succeeded on branch: ${env.GIT_BRANCH_RESOLVED}"
        }
        failure {
            echo "Pipeline failed on branch: ${env.GIT_BRANCH_RESOLVED}"
        }
        always {
            // Secrets are written into the workspace; never leave them behind.
            sh 'rm -f "$WORKSPACE/.env" "$WORKSPACE"/vault_*.json || true'
            cleanWs()
        }
    }
}
