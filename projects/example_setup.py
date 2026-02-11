"""
Example project setup script.

This script is run before each conversation to prepare the working environment.
It runs in the conversation's working directory.

You can use it to:
- Create initial files
- Set up directory structure
- Clone repositories
- Install dependencies
- Generate context for Claude

The script's stdout is passed as context to Claude's initial prompt.
"""

import os
import sys

# Create a basic project structure
os.makedirs("src", exist_ok=True)
os.makedirs("tests", exist_ok=True)

# Create a sample file if it doesn't exist
if not os.path.exists("src/main.py"):
    with open("src/main.py", "w") as f:
        f.write('"""Main application module."""\n\n\ndef main():\n    print("Hello, world!")\n\n\nif __name__ == "__main__":\n    main()\n')

if not os.path.exists("tests/__init__.py"):
    with open("tests/__init__.py", "w") as f:
        f.write("")

# Print context for Claude
print("Project initialized with the following structure:")
print("  src/main.py - Main application module")
print("  tests/ - Test directory")
print()
print("This is a Python project. Help the user build and improve it.")
