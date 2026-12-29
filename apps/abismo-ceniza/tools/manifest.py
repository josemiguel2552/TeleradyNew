# Genera assets/manifest.js a partir de los JSON de cada lote de recursos.
import json, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
env = json.load(open(os.path.join(D, 'env.json')))
out = {'env': {'floors': env['floors'], 'floorN': env.get('floorN', 0), 'walls': env['walls'], 'low': env.get('low', {}), 'wallv': env.get('wallv', {}), 'walls2': env.get('walls2', {}), 'props': env['props']}, 'decals': env.get('decals', {})}
for k in ('chars', 'ui', 'fx'):
    p = os.path.join(D, k + '.json')
    if os.path.exists(p): out[k] = json.load(open(p))
if 'ui' in out: out['icons'] = out['ui'].get('icons', {})
open(os.path.join(D, 'manifest.js'), 'w').write('// Generado por tools/manifest.py\nG.ASSETS = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print('manifest ok', list(out))
