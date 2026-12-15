"""Build the unsigned pilot widget. Sign for the actual TV with Samsung tools."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from xml.etree import ElementTree
root = Path(__file__).resolve().parent
ElementTree.parse(root / 'samsung/config.xml')
with ZipFile(root / 'downloads/MundoComidaSamsung.wgt', 'w') as archive:
    for source in ['samsung/config.xml', 'samsung/index.html', 'webos/icon.png']:
        info = ZipInfo(Path(source).name)
        info.external_attr = 0o100644 << 16
        archive.writestr(info, (root / source).read_bytes(), ZIP_DEFLATED)
