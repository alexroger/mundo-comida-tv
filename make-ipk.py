# Build an IPK for pilot testing without the optional webOS CLI.
import io, tarfile, json, pathlib
root=pathlib.Path(__file__).resolve().parent
src=root/'webos'
app=json.loads((src/'appinfo.json').read_text())
name=app['id']
v=app['version']
def archive(files):
 b=io.BytesIO()
 with tarfile.open(fileobj=b,mode='w:gz',format=tarfile.GNU_FORMAT) as tar:
  for path,data in files.items():
   t=tarfile.TarInfo('./'+path);t.mode=0o644;t.size=len(data)
   tar.addfile(t,io.BytesIO(data))
 return b.getvalue()
files={'usr/palm/applications/'+name+'/'+p.name:p.read_bytes() for p in src.iterdir() if p.is_file() and not p.name.startswith('.')}
files['usr/palm/packages/'+name+'/packageinfo.json']=json.dumps({'id':name,'version':v,'app':name,'vendor':app['vendor'],'type':'regular'}).encode()
control=f"""Package: {name}
Version: {v}
Architecture: all
Maintainer: Mundo Comida
Section: misc
Priority: optional
Installed-Size: {1+sum(map(len,files.values()))//1024}
Description: Mundo Comida TV
"""
with (root/'MundoComidaLG.ipk').open('wb') as f:
 f.write(b'!<arch>\n')
 for label,data in [('debian-binary',b'2.0\n'),('control.tar.gz',archive({'control':control.encode()})),('data.tar.gz',archive(files))]:
  f.write(f'{label:<16}{0:<12}{0:<6}{0:<6}{"100644":<8}{len(data):<10}`\n'.encode())
  f.write(data)
  if len(data)%2:f.write(b'\n')

