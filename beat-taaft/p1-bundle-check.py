#!/usr/bin/env python3
"""Bundle check: apply the P1-10, P1-11, P1-13, P1-14 appliers IN ORDER
(10 -> 11 -> 13 -> 14) to a single copy of the live file, proving the
anchors do not collide and the final file is valid. Writes
/tmp/solvefind-bundle-patched.html. Each applier is loaded as a module
with its LIVE/PATCHED/DIFF globals overridden to the chain files.
"""
import shutil
import sys

STEPS = [
    ('p1-detail-depth-live-patch.py', '/tmp/combined-0.html', '/tmp/combined-1.html'),
    ('p1-related-tasks-live-patch.py', '/tmp/combined-1.html', '/tmp/combined-2.html'),
    ('p1-dark-mode-live-patch.py', '/tmp/combined-2.html', '/tmp/combined-3.html'),
    ('p1-report-dead-link-live-patch.py', '/tmp/combined-3.html', '/tmp/combined-4.html'),
]


def run_applier(path, live, patched):
    src = open(path, encoding='utf-8').read()
    ns = {'__name__': 'bundle_driver'}
    exec(compile(src, path, 'exec'), ns)
    ns['LIVE'] = live
    ns['PATCHED'] = patched
    ns['DIFF'] = '/tmp/bundle-' + patched.split('/')[-1].replace('.html', '.patch')
    old_argv = sys.argv
    sys.argv = [path]
    try:
        ns['main']()
    finally:
        sys.argv = old_argv


def main():
    shutil.copyfile('/home/hatch/workspace/ts-spaces/solvefind/index.html',
                    '/tmp/combined-0.html')
    for path, live, patched in STEPS:
        print('=== %s: %s -> %s ===' % (path, live, patched))
        run_applier('/home/hatch/workspace/solvefind/beat-taaft/' + path,
                    live, patched)
    shutil.copyfile('/tmp/combined-4.html', '/tmp/solvefind-bundle-patched.html')
    print('Bundle written: /tmp/solvefind-bundle-patched.html')


if __name__ == '__main__':
    main()
