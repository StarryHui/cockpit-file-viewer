%global debug_package %{nil}
%{!?pkg_version:%define pkg_version 1.0.3}

Name:           cockpit-file-viewer
Version:        %{pkg_version}
Release:        1%{?dist}
Summary:        Native Cockpit plugin for browsing, previewing, and managing files

License:        MIT
URL:            https://github.com/StarryHui/cockpit-file-viewer
Source0:        %{name}-%{version}.tar.gz
BuildArch:      noarch

Requires:       cockpit-bridge >= 239
Requires:       python3
Requires:       tar

%description
A lightweight Cockpit web console plugin built with PatternFly 6 that
provides directory browsing (list and grid views with lazy image thumbnails),
inline previews (syntax-highlighted code, rendered Markdown, images with
zoom/rotate/gallery navigation, audio and video), inline text editing,
chunked drag-and-drop uploads, archive downloads, permissions/ownership
management, and archive compression/extraction.

%prep
%setup -q -n %{name}-%{version}

%build
# Pre-built static assets in dist/

%install
rm -rf %{buildroot}
mkdir -p %{buildroot}%{_datadir}/cockpit/file-viewer
cp -a dist/. %{buildroot}%{_datadir}/cockpit/file-viewer/

%files
%license LICENSE
%doc README.md
%{_datadir}/cockpit/file-viewer/

%changelog
* Sun Dec 13 2026 StarryHui <niuzaniuza@outlook.com> - 1.0.3-1
- Match Cockpit 337 native page chrome padding, 1px card border, and rounded corners

* Sun Dec 13 2026 StarryHui <niuzaniuza@outlook.com> - 1.0.2-1
- Add virtual scrolling, React.memo, and lazy action menus for large directories
- Add two-tier thumbnail downscaling (server Pillow / client 320px WebP) and cancellable loading
- Switch binary reads and archive downloads to zero-copy Blob(chunks)
- Optimize CodeEditor typing latency and replace read-only code table with sticky-gutter <pre>

* Sun Dec 13 2026 StarryHui <niuzaniuza@outlook.com> - 1.0.1-1
- Add RPM packaging alongside DEB and npm releases
- Restore full-width layout and single horizontal scrollbar
- Support Cockpit official po.js i18n, wheel-zoom/pan image viewer, and syntax-highlighted code editor
