"""Find a Node package the way Node does: in node_modules here, or in a folder above.

In AI Quest Studio the packages of all styles live one folder up, so nothing may point at
`<project>/node_modules/...` directly.
"""
import os


def node_package(root, name):
    """Folder of the installed package `name`, searched from `root` upwards. None if it is not installed."""
    d = os.path.abspath(root)
    while True:
        p = os.path.join(d, 'node_modules', *name.split('/'))
        if os.path.isdir(p):
            return p
        up = os.path.dirname(d)
        if up == d:
            return None
        d = up
