# PlatformIO extra script: build a `platform = native` environment with the aarch64
# (Raspberry Pi 5) cross toolchain instead of the host's own compiler.
#
# Used by [env:court_pi_arm64] and [env:pi_hal_arm64] in platformio.ini, so the
# arm64 builds take every flag from the same environments the host builds do —
# nothing about the Pi build is written down twice. `make test-pi-arm64` runs the
# results under qemu-aarch64. Needs `g++-aarch64-linux-gnu` (Debian/Ubuntu).
#
# The native platform's library builders invoke the tools BY NAME (`g++`, `ar`),
# whatever CXX says, so the swap is a directory of those names linked to the
# cross tools, put first on the build's PATH — every construction environment,
# libraries and src/ alike, inherits it.
import os
import shutil

Import("env")  # noqa: F821  (PlatformIO's SCons namespace)

PREFIX = "aarch64-linux-gnu-"
NAMES = ("gcc", "g++", "cc", "c++", "ar", "ranlib")

if shutil.which(PREFIX + "g++") is None:
    raise SystemExit(f"{PREFIX}g++ is not installed (apt-get install g++-aarch64-linux-gnu)")

bin_dir = os.path.join(env.subst("$PROJECT_BUILD_DIR"), "aarch64-bin")  # noqa: F821
os.makedirs(bin_dir, exist_ok=True)
for name in NAMES:
    tool = PREFIX + ("gcc" if name == "cc" else "g++" if name == "c++" else name)
    link = os.path.join(bin_dir, name)
    if not os.path.islink(link):
        os.symlink(shutil.which(tool), link)
env.PrependENVPath("PATH", bin_dir)  # noqa: F821
