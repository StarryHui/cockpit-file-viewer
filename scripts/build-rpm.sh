#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-$(node -p "JSON.parse(require('fs').readFileSync('${ROOT_DIR}/package.json','utf8')).version")}"
VERSION="${VERSION#v}"
# RPM Version tag cannot contain hyphens; normalize pre-release hyphen if present
RPM_VERSION="${VERSION//-/.}"

PKG_NAME="cockpit-file-viewer"
SPEC_FILE="${ROOT_DIR}/packaging/${PKG_NAME}.spec"

if ! command -v rpmbuild >/dev/null 2>&1; then
    echo "Error: rpmbuild not found. Install the 'rpm' package (e.g. apt install rpm / dnf install rpm-build)." >&2
    exit 1
fi

if [[ ! -d "${ROOT_DIR}/dist" ]]; then
    echo "dist/ not found, building production bundle..."
    (cd "${ROOT_DIR}" && npm run build:prod)
fi

TOPDIR="$(mktemp -d)"
trap 'rm -rf "${TOPDIR}"' EXIT

mkdir -p "${TOPDIR}"/{BUILD,BUILDROOT,RPMS,SOURCES,SPECS,SRPMS}

SRC_STAGE="${TOPDIR}/${PKG_NAME}-${RPM_VERSION}"
mkdir -p "${SRC_STAGE}/dist"
cp -a "${ROOT_DIR}/dist/." "${SRC_STAGE}/dist/"
cp "${ROOT_DIR}/LICENSE" "${SRC_STAGE}/LICENSE"
cp "${ROOT_DIR}/README.md" "${SRC_STAGE}/README.md"

tar -C "${TOPDIR}" -czf "${TOPDIR}/SOURCES/${PKG_NAME}-${RPM_VERSION}.tar.gz" "${PKG_NAME}-${RPM_VERSION}"

rpmbuild -bb \
    --define "_topdir ${TOPDIR}" \
    --define "pkg_version ${RPM_VERSION}" \
    --define "dist %{nil}" \
    "${SPEC_FILE}"

RPM_PATH="$(find "${TOPDIR}/RPMS" -name '*.rpm' | head -n 1)"
if [[ -z "${RPM_PATH}" || ! -f "${RPM_PATH}" ]]; then
    echo "Error: RPM build produced no output file." >&2
    exit 1
fi

OUT_RPM="${ROOT_DIR}/$(basename "${RPM_PATH}")"
cp "${RPM_PATH}" "${OUT_RPM}"
echo "Built RPM package: ${OUT_RPM}"
