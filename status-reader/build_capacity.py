"""開発時のみ使用。固定版の種族データとライセンスから所持数表を作る。"""
import hashlib
import json
import sys
from pathlib import Path

revision = '59b08da54e29bcda9f877be31dc832a4618bdc1a'
forms = ['', 'Halloween', 'Holiday', 'Alola', 'Paldea', 'Amped', 'Low Key',
         'Small', 'Medium', 'Large', 'Jumbo', 'Captain', 'Halloween2', 'Hisui']
source = Path(sys.argv[1]).read_bytes()
license_text = Path(sys.argv[2]).read_text()
if hashlib.sha256(source).hexdigest() != '1d8c588eed43b06193b72c438b6b080c447f6d7b86f745614b240656b8cf8385':
    raise ValueError('データの版とフォーム対応を再確認してください')
if 'nitoyon' not in license_text or '*/' in license_text:
    raise ValueError('LICENSE.md を確認してください')
data = {}
for item in json.loads(source):
    if not item['carryLimit']:
        continue
    # チェッカーでのドオーの代表キーは980。別名の重複登録を避ける。
    key = item['id']
    if key != 980:
        key += 4096 * forms.index(item.get('form', ''))
    if key in data:
        raise ValueError(key)
    data[key] = item['carryLimit'] + 5 * max(0, item['evolutionCount'])
url = f'https://github.com/nitoyon/pokesleep-tool/blob/{revision}/src/data/pokemon.json'
Path(__file__).with_name('capacity.js').write_text(
    f'/* 基礎最大所持数（進化分込み）。build_capacity.py で生成。\n{url}\n{license_text}\n*/\n'
    + 'const baseCapacity = ' + json.dumps(data, indent=2, sort_keys=True) + '\n')
