#!/bin/bash
# The "Process Python libraries" build phase of FormBlocks for iPhone and iPad. Xcode runs it after Copy Bundle Resources
# and before Embed Frameworks; ./formblocks ios puts everything it copies in place.
set -e

STOP() { echo "error: $*" >&2; exit 1; }

PYTHON="Frameworks/Python.xcframework"
STAGED="$PROJECT_DIR/staged"
APP="$CODESIGNING_FOLDER_PATH"

[ -n "$PROJECT_DIR" ] && [ -n "$APP" ] || STOP "this script is run by Xcode while it builds the app"
[ -f "$PROJECT_DIR/$PYTHON/build/utils.sh" ] && [ -f "$STAGED/app/formblocks_ios.py" ] ||
  STOP "Python is not in place yet. Run ./formblocks ios in the FormBlocks folder, then build again."
[ "$ARCHS" = arm64 ] ||
  STOP "FormBlocks is built for arm64 only, not for: $ARCHS. Choose an iPhone or iPad, or a simulator on a Mac with Apple silicon."

case "$EFFECTIVE_PLATFORM_NAME" in
  -iphonesimulator) PACKAGES="app_packages.iphonesimulator" ;;
  -iphoneos) PACKAGES="app_packages.iphoneos" ;;
  *) STOP "FormBlocks is not built for $EFFECTIVE_PLATFORM_NAME" ;;
esac
[ -d "$STAGED/$PACKAGES/numpy" ] || STOP "$PACKAGES is missing. Run ./formblocks ios again."

export EXPANDED_CODE_SIGN_IDENTITY="${EXPANDED_CODE_SIGN_IDENTITY:--}"
export EXPANDED_CODE_SIGN_IDENTITY_NAME="${EXPANDED_CODE_SIGN_IDENTITY_NAME:-ad hoc}"

rsync -a --delete "$STAGED/app/" "$APP/app/"
rsync -a --delete "$STAGED/$PACKAGES/" "$APP/app_packages/"

source "$PROJECT_DIR/$PYTHON/build/utils.sh"
install_python "$PYTHON" app_packages
