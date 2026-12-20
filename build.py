"""Use the same course builder locally and on Railway."""
import subprocess

subprocess.run(["node", "build.mjs"], check=True)