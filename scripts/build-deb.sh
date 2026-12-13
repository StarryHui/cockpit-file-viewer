#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-$(node -p "JSON.parse(require('fs').readFileSync('${ROOT_DIR}/package.json','utf8')).version")}"
# Strip leading 'v' if passed from a git tag
VERSION="${VERSION#v}"

PKG_NAME="cockpit-file-viewer"
OUT_DEB="${ROOT_DIR}/${PKG_NAME}_${VERSION}_all.deb"

if [[ ! -d "${ROOT_DIR}/dist" ]]; then
    echo "dist/ not found, building production bundle..."
    (cd "${ROOT_DIR}" && npm run build:prod)
fi

STAGE="$(mktemp -d)"
trap 'rm -rf "${STAGE}"' EXIT
chmod 0755 "${STAGE}"

mkdir -p "${STAGE}/DEBIAN"
mkdir -p "${STAGE}/usr/share/cockpit/file-viewer"
mkdir -p "${STAGE}/usr/share/doc/${PKG_NAME}"

cp -a "${ROOT_DIR}/dist/." "${STAGE}/usr/share/cockpit/file-viewer/"
cp "${ROOT_DIR}/LICENSE" "${STAGE}/usr/share/doc/${PKG_NAME}/copyright"
cp "${ROOT_DIR}/README.md" "${STAGE}/usr/share/doc/${PKG_NAME}/README.md"

INSTALLED_SIZE="$(du -sk "${STAGE}/usr" | awk '{print $1}')"

cat > "${STAGE}/DEBIAN/control" <<EOF
Package: ${PKG_NAME}
Version: ${VERSION}
Section: admin
Priority: optional
Architecture: all
Installed-Size: ${INSTALLED_SIZE}
Depends: cockpit-bridge (>= 239), python3, tar
Maintainer: StarryHui <niuzaniuza@outlook.com>
Homepage: https://github.com/StarryHui/cockpit-file-viewer
Description: Native Cockpit plugin for browsing, previewing, and managing files
 A lightweight Cockpit web console plugin built with PatternFly 6 that
 provides directory browsing (list and grid views with lazy image thumbnails),
 inline previews (syntax-highlighted code, rendered Markdown, images with
 zoom/rotate/gallery navigation, audio and video), inline text editing,
 chunked drag-and-drop uploads, archive downloads, permissions/ownership
 management, and archive compression/extraction.
EOF

chmod 0755 "${STAGE}/DEBIAN"
chmod 0644 "${STAGE}/DEBIAN/control"

dpkg-deb --root-owner-group --build "${STAGE}" "${OUT_DEB}"
echo "Built Debian package: ${OUT_DEB}"
