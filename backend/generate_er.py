from pathlib import Path
from app.core.db import Base
from app import models
lines=['# ER-диаграмма','', '```mermaid','erDiagram']
for table in Base.metadata.sorted_tables:
    lines.append('    '+table.name+' {')
    for col in table.columns:
        kind='uuid' if col.name=='id' or col.name.endswith('_id') else str(col.type).split('(')[0].lower().replace(' ','_')
        key=' PK' if col.primary_key else ' FK' if col.foreign_keys else ''
        lines.append(f'        {kind} {col.name}{key}')
    lines.append('    }')
    for fk in table.foreign_keys:
        lines.append(f'    {fk.column.table.name} ||--o{{ {table.name} : "{fk.parent.name}"')
lines.append('```')
Path('../docs/ER.md').write_text('\n'.join(lines),encoding='utf-8')
