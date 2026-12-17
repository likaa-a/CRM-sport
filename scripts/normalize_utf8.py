from pathlib import Path
root=Path(__file__).resolve().parents[1]
excluded={'.git','.venv','node_modules','dist','test-results','playwright-report','.local'}
suffixes={'.py','.ini','.mako','.json','.ts','.tsx','.css','.html','.md','.conf','.sh','.yml','.yaml'}
for file in root.rglob('*'):
    if excluded.intersection(file.relative_to(root).parts) or not file.is_file():
        continue
    if file.suffix in suffixes or file.name in {'Dockerfile','.env.example','.gitignore','.dockerignore'}:
        data=file.read_bytes()
        if data.startswith(b'\xef\xbb\xbf'):
            file.write_bytes(data[3:])
            print(file.relative_to(root))
