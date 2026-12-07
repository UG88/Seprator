#!/usr/bin/env bash
# Seprator v1.0.0 — Clean-Room Installer, Updater & Uninstaller
# Author: UNTILGAMER (UG88)
# One-line install:
#   curl -fsSL https://raw.githubusercontent.com/UG88/Seprator/main/install.sh | sudo bash -s -- install
set -euo pipefail

SEPRATOR_VERSION="1.0.0"
SEPRATOR_AUTHOR="UNTILGAMER (UG88)"
REPO_URL="${SEPRATOR_REPO_URL:-https://github.com/UG88/Seprator.git}"
INSTALL_DIR="${SEPRATOR_INSTALL_DIR:-/opt/seprator}"
PANEL_PATH="${PANEL_PATH:-/var/www/pterodactyl}"
DAEMON_URL="${DAEMON_URL:-http://127.0.0.1:8443}"
TARGET="${SEPRATOR_TARGET:-auto}"
VERSION_FILE="${INSTALL_DIR}/version.json"

usage() {
    cat <<EOF
Seprator v${SEPRATOR_VERSION} by ${SEPRATOR_AUTHOR}
Usage: $0 <install|update|uninstall|version> [--panel-path <path>] [--target auto|v1|v2]
EOF
}

require_root() {
    if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
        echo "error: run as root (sudo)" >&2
        exit 1
    fi
}

write_version_file() {
    local action="$1"
    mkdir -p "${INSTALL_DIR}"
    cat >"${VERSION_FILE}" <<JSON
{
  "product": "Seprator",
  "author": "${SEPRATOR_AUTHOR}",
  "version": "${SEPRATOR_VERSION}",
  "panel_path": "${PANEL_PATH}",
  "target": "${TARGET}",
  "last_action": "${action}",
  "updated_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
JSON
}

sync_repo() {
    if ! command -v git >/dev/null 2>&1; then
        DEBIAN_FRONTEND=noninteractive apt-get update -qq
        DEBIAN_FRONTEND=noninteractive apt-get install -y -qq git
    fi
    if [[ -d "${INSTALL_DIR}/.git" ]]; then
        git -C "${INSTALL_DIR}" pull --ff-only
    elif [[ ! -f "${INSTALL_DIR}/Cargo.toml" ]]; then
        rm -rf "${INSTALL_DIR}"
        git clone --depth 1 "${REPO_URL}" "${INSTALL_DIR}"
    fi
}

ensure_rust_and_build() {
    export PATH="${HOME}/.cargo/bin:${PATH}"
    if ! command -v cargo >/dev/null 2>&1; then
        DEBIAN_FRONTEND=noninteractive apt-get update -qq
        DEBIAN_FRONTEND=noninteractive apt-get install -y -qq build-essential pkg-config libssl-dev curl
        curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- --default-toolchain stable -y
        export PATH="${HOME}/.cargo/bin:${PATH}"
    fi
    (cd "${INSTALL_DIR}" && cargo build --release -p seprator-cli -p seprator-server)
}

do_install() {
    require_root
    sync_repo
    ensure_rust_and_build
    "${INSTALL_DIR}/target/release/seprator" doctor --panel-path "${PANEL_PATH}"
    "${INSTALL_DIR}/target/release/seprator" install --panel-path "${PANEL_PATH}" --daemon-url "${DAEMON_URL}" --target "${TARGET}" --non-interactive
    if [[ -d "${INSTALL_DIR}/frontend/dist" ]]; then
        rm -rf "${PANEL_PATH}/public/seprator-app"
        mkdir -p "${PANEL_PATH}/public/seprator-app"
        cp -r "${INSTALL_DIR}/frontend/dist/." "${PANEL_PATH}/public/seprator-app/"
        chown -R www-data:www-data "${PANEL_PATH}/public/seprator-app"
    fi
    systemctl daemon-reload || true
    systemctl enable --now sepratord || true
    write_version_file "install"
    echo "Seprator v${SEPRATOR_VERSION} installed."
}

do_update() {
    require_root
    sync_repo
    do_install
    write_version_file "update"
}

do_uninstall() {
    require_root
    systemctl disable --now sepratord 2>/dev/null || true
    if [[ -x "${INSTALL_DIR}/target/release/seprator" ]]; then
        "${INSTALL_DIR}/target/release/seprator" uninstall --panel-path "${PANEL_PATH}"
    fi
    rm -f "${VERSION_FILE}"
    echo "Seprator uninstalled from ${PANEL_PATH}."
}

CMD="${1:-}"
shift || true
while [[ $# -gt 0 ]]; do
    case "$1" in
        --panel-path) PANEL_PATH="${2:-}"; shift 2 ;;
        --target) TARGET="${2:-auto}"; shift 2 ;;
        *) shift ;;
    esac
done

case "${CMD}" in
    install) do_install ;;
    update) do_update ;;
    uninstall) do_uninstall ;;
    version)
        echo "Seprator v${SEPRATOR_VERSION} by ${SEPRATOR_AUTHOR}"
        [[ -f "${VERSION_FILE}" ]] && cat "${VERSION_FILE}"
        ;;
    *) usage; exit 1 ;;
esac
