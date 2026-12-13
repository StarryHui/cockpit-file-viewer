PACKAGE_NAME := file-viewer
PREFIX ?= /usr/local
DESTDIR ?=
INSTALL_DIR := $(DESTDIR)$(PREFIX)/share/cockpit/$(PACKAGE_NAME)

.PHONY: all build dev typecheck install uninstall deb rpm clean

all: build

build:
	npm run build:prod

dev:
	npm run build

typecheck:
	npm run typecheck

install: build
	mkdir -p "$(INSTALL_DIR)"
	cp -a dist/. "$(INSTALL_DIR)/"
	@echo "Installed to $(INSTALL_DIR)"

uninstall:
	rm -rf "$(INSTALL_DIR)"
	@echo "Removed $(INSTALL_DIR)"

deb: build
	bash scripts/build-deb.sh

rpm: build
	bash scripts/build-rpm.sh

clean:
	rm -rf dist *.deb *.rpm *.tgz
