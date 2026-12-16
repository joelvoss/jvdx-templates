#!/usr/bin/env uv run
"""Update direct dependency declarations and regenerate the uv lock file."""

import re
import shutil
import subprocess
import sys
from pathlib import Path

# Matches tree lines like:
# ├── fastapi[standard] v0.115.12 (latest: v0.115.14)
# ├── mypy v1.16.0 (group: dev) (latest: v1.16.1)
_OUTDATED_RE = re.compile(
    r"[├└]── (.+?)\s+v\d+\.\d+\.\d+(?:\.\d+)?\s+"
    r"(?:\(group: dev\)\s+)?\(latest: v(\d+\.\d+\.\d+(?:\.\d+)?)\)"
)


def get_uv_executable() -> str:
    """Resolve the uv executable path or exit if uv is not installed."""
    uv_path = shutil.which("uv")
    if uv_path is None:
        print("Error: uv command not found. Please install uv first.")
        sys.exit(1)
    return uv_path


def run_uv(uv_path: str, args: list[str], project_dir: Path) -> str:
    """Run a uv command in the project directory and return its stdout.

    Raises:
        SystemExit: If uv exits with a non-zero status.
    """
    try:
        result = subprocess.run(  # noqa: S603
            [uv_path, *args],
            cwd=project_dir,
            capture_output=True,
            text=True,
            check=True,
        )
        return result.stdout
    except subprocess.CalledProcessError as e:
        cmd = " ".join(["uv", *args])
        print(f"❌ Error running '{cmd}': {e}")
        if e.stdout:
            print(f"Output: {e.stdout}")
        if e.stderr:
            print(f"Error: {e.stderr}")
        sys.exit(1)


def parse_outdated_output(output: str) -> dict[str, tuple[str, bool]]:
    """Parse ``uv tree --outdated -d1`` output into latest versions and groups.

    Returns:
        Base package names mapped to ``(latest_version, is_dev_dependency)``.
    """
    outdated: dict[str, tuple[str, bool]] = {}
    for line in output.splitlines():
        if match := _OUTDATED_RE.search(line):
            base_package = match.group(1).split("[", 1)[0]
            outdated[base_package] = (match.group(2), "(group: dev)" in line)
    return outdated


def update_dependencies_in_content(
    content: str, outdated_packages: dict[str, tuple[str, bool]]
) -> tuple[str, list[str]]:
    """Bump outdated dependency version specifiers in pyproject.toml text.

    Returns:
        The updated file text and human-readable update summaries.
    """
    updated_packages: list[str] = []

    for package_name, (latest_version, _) in outdated_packages.items():
        pkg = re.escape(package_name)
        if "[" not in package_name:
            pkg += r"(?:\[[^\]]+\])?"
        pattern = rf'(\s+")({pkg})([><=!~]+)(\d+\.\d+\.\d+(?:\.\d+)?)(.*?")'
        match = re.search(pattern, content)
        if not match:
            continue
        prefix, name, op, current, suffix = match.group(1, 2, 3, 4, 5)
        replacement = f"{prefix}{name}{op}{latest_version}{suffix}"
        content = content.replace(match.group(0), replacement, 1)
        updated_packages.append(f"{name}: {current} → {latest_version}")

    return content, updated_packages


def main() -> None:
    """Update outdated direct dependencies and regenerate the lock file."""
    print("🔍 Checking for outdated dependencies...")

    project_dir = Path(__file__).resolve().parents[1]
    uv_path = get_uv_executable()
    pyproject_path = project_dir / "pyproject.toml"

    outdated_output = run_uv(uv_path, ["tree", "--outdated", "-d1"], project_dir)
    outdated_packages = parse_outdated_output(outdated_output)
    if not outdated_packages:
        print("✅ No outdated dependencies found!")
        return

    print(f"📦 Found {len(outdated_packages)} outdated dependencies:")
    for package, (version, is_dev) in outdated_packages.items():
        group = " (dev)" if is_dev else ""
        print(f"  • {package} → {version}{group}")

    try:
        current_content = pyproject_path.read_text(encoding="utf-8")
    except OSError as e:
        print(f"Error reading {pyproject_path}: {e}")
        sys.exit(1)

    updated_content, updated_packages = update_dependencies_in_content(
        current_content, outdated_packages
    )
    if not updated_packages:
        print("⚠️  No dependencies were updated in pyproject.toml")
        return

    try:
        pyproject_path.write_text(updated_content, encoding="utf-8")
    except OSError as e:
        print(f"Error writing to {pyproject_path}: {e}")
        sys.exit(1)

    print(f"\n✅ Successfully updated {len(updated_packages)} dependencies:")
    for update in updated_packages:
        print(f"  • {update}")

    print("\n📝 Updated pyproject.toml saved!")
    print("Recreating lock file...")
    run_uv(uv_path, ["lock", "--project", str(project_dir)], project_dir)
    print("Lock file recreated successfully!")


if __name__ == "__main__":
    main()
