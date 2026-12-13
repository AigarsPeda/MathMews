/** Extract editable material slots from the exported meshes. A node may also
 * carry trim, stitching or hardware that must keep its authored finish. */
import fs from 'node:fs';
import sharp from 'sharp';
import { buildFurnitureMasks } from './build-furniture-masks.mjs';

const rules = [
  [/^bathroomBathSpa$/, /^Bath exterior /],
  [/^bathroom(ShowerSpa|SpaVanity|LightLedge|BotanicalShelf)$/, /^Satin oak veneer$/],
  [/^bathroomMirrorSpa$/, /^Bronze surround$/],
  [/^windowSpa$/, /^Window area Garden frame/],
  [/^kitchen(GraphiteHood|Canisters|WireBasket)$/, /^Brushed copper$/],
  [/^kitchen(Graphite|BarStoolWire|Espresso|CupTray|Thermos)/, /^Powder coat$/],
  [/^kitchenLoft(Range|Sink|Pantry|Island)$/, /^Satin oak veneer$/],
  [/^kitchenBarStoolLoft$/, /^Loft tweed$/],
  [/^kitchenLoftUtensils$/, /^DED7CD$/],
  [/^kitchenLoftJar$/, /^676160$/],
  [/^lampPendantLoft$/, /^Satin steel$/],
  [/^kidsCrib$/, /^Loft butter$/],
  [/^chairRockingNursery$/, /^Loft vanilla$/],
  [/^(kidsToyChest|kidsChangingTable)$/, /^F4E6CB$/],
  [/^(kidsTeddyShelf|kidsBearPoster)$/, /^D99B60$/],
  [/^kidsWickerBasket$/, /^Willow braid$/],
  [/^lampCloud$/, /^Lamp glow Cloud diffuser$/],
  [/^rugJute$/, /^Coiled jute$/],
  [/^sofaLilac$/, /^Loft lilac$/],
  [/^chairPebble$/, /^Loft marshmallow$/],
  [/^(shelfLibrary|computerMeadow|kidsDuskPoster)$/, /^F4EDE7$/],
  [/^kidsNotesPoster$/, /^DAAB7C$/],
  [/^kidsPencils$/, /^9484CB$/],
  [/^bedroomSlippers$/, /^(A0AD64|C4CF87)$/],
  [/^sofaPoppy$/, /^(Loft poppy|EA483B)$/],
  [/^(tablePoppy|kidsAccentPanel|kidsGalleryPoster|deskStudio)$/, /^EA483B$/],
  [/^rugSquare$/, /^Loft poppy$/],
  [/^(kidsLibrary|kidsLedges)$/, /^E1B78C$/],
  [/^(shelfGrid|computerStudio|kidsSketchbook)$/, /^F5F5F3$/],
  [/^computer(BendedScreen|NewImac|OldImac|OldPc|RotationScreen|VerticalScreen)/, /^(cream|dark)$/],
  [/^computer(New|Old)Keyboard$/, /^cream$/],
  [/^plant(Small|A|B|E|Potted)$/, /^Terracotta planter$/],
  [/^plantCactus[AB]$/, /^(blue|rose)$/],
  [/^(bedroomBedCitrus|deskCitrus|chairShell|chairSwivel|kidsBookCubby|kidsDisplayShelf|kidsSunsetPoster|lampTableCube)$/, /^FA792C$/],
  [/^bedroomCitrus(Stand|Dresser)$/, /^F5F3ED$/],
  [/^computerDual$/, /^283640$/],
  [/^rugCloud$/, /^Loft cloud$/],
  [/^bedroomBedLoft$/, /^Loft (flax|fold)$/],
  [/^bedroom(LoftStand|LoftPanel|OakStool)$/, /^Satin oak veneer$/],
  [/^chairCove$/, /^Loft boucle$/],
  [/^plantOlive$/, /^49403A$/],
  [/^lampTableReading$/, /^322D2C$/],
  [/^windowOakWide$/, /^Window area (wood|cream)$/],
  [/^yarn/, /^(red|blue)$/],
  [/^bathroomSoap/, /^(green|red|gold)$/],
  [/^officeStickyNote/, /^(rose|sage|blue|pink|green|red)$/],
  [/^booksBookGreen$/, /^green$/],
  [/^livingFireplaceCream$/, /^(F9E8C8|F7E7C8|F5DEC0|cream)$/],
  [/^lampTableCeramic$/, /^teal$/],
  [/^rugFlowerPink$/, /^E899A6$/],
  [/^(rugBraidedRound|bathroomBathCarpet)$/, /^(AF8AB0|Lavender terry)$/],
  [/^carpetSmall$/, /^Vanilla fleece$/],
  [/^bedroomRug$/, /^Oatmeal loop pile$/],
  [/^bed-house/, /^Wildflower coverlet$/],
  [/^bed-/, /^(brown|blue|red|green|pink|purple)$/],
  [/^(sofaLoft|livingDuo|livingPouf|chairSling|livingLowTable)$/, /^Loft (linen|corduroy|velvet|hide|stone)$/],
  [/^sofaPillow$/, /^E98897$/],
  [/^sofa/, /^(Brushed linen|Saddle leather)$/],
  [/^chairClassic/, /^A5C0AD$/],
  [/^chairRocking/, /^A0BCA7$/],
  [/^chairOffice/, /^(D49D7C|99AE97|688374)$/],
  [/^chairGaming/, /^(35485A|577486)$/],
  [/^japaneseSeat$/, /^(F8EBD6|FFF3D9|EAD7BD)$/],
  [/^kitchenChair/, /^(teal|cream|paper)$/],
  [/^kitchenBarStool/, /^(Espresso leather|80B8AD|DB8997)$/],
  [/^kitchenModern/, /matte cabinetry$|^Fluted front$/],
  [/^kitchenWallCabinet/, /matte cabinetry$|^Fluted front$|^wood$/],
  [/^(kitchenSinkCabinet|bathroomDoubleVanity)$/, /^(wood|Fluted front)$/],
  [/^kitchenIsland$/, /^sage$/],
  [/^kitchenFridge$/, /^teal$/],
  [/^kitchenRange$/, /^(grey|cream)$/],
  [/^kitchenMicrowave$/, /^cream$/],
  [/^kitchenMixer/, /^(pink|teal)$/],
  [/^table/, /^(Satin oak veneer|D9A375|ECADA4|8EBBCB|BAA7CF)$/],
  [/^(living(Small)?Table|japaneseTable|office(DrawingTable|KitchenTable|ProjectorStand)|kitchenDiningTable|desk)/, /^(Satin oak veneer|65827E)$/],
  [/^(livingShelving|shelf|office(Long)?Rack)/, /^(Satin oak veneer|green|blue|CC9057|DBA46A|668C86|A9C0AA)$/],
  [/^(japaneseShelf|bathroomLongShelf)$/, /^wood$/],
  [/^(japanese(Closet|ClothesCase)|office(Metallic|Wood)Closet)/, /^(Satin oak veneer|Fluted front|silver)$/],
  [/^bedroom(Dresser|Nightstand|Wardrobe|Vanity|QuiltChest)$/, /^Satin oak veneer$/],
  [/^bedroomBench$/, /^(477D86|93B7B6)$/],
  [/^(bedroom(DoubleBed|Bed)|kidsCottageBed)/, /^(Wildflower coverlet|Periwinkle cotton|788FCC|AA98CA|E99493|9BC5D8)$/],
  [/^bathroom(Bath(Oval|Clawfoot|Ani)|Jacuzzi)/, /^Bath exterior /],
  [/^bathroom(WcFurniture|TowelStand|SmallShelf)$/, /^(Satin oak veneer|F6E2BC)$/],
  [/^bathroom(HangingTowel|Towel(Blue|Green|Red))$/, /^(679FC1|blue|green|red)$/],
  [/^curtain/, /curtain fabric$/],
  [/^wallSpot/, /^Spotlight /],
  [/^plantTall/, /^(BF7453|EBADA3|74A5BB|AE93B6)$/],
  [/^bowl/, /^(wood|blue|pink|purple)$/],
  [/^catTree/, /^(wood|pink|blue)$/],
  [/^officeCopyMachine/, /^(68727B|454F5A|D7C4AF|F5ECDD)$/],
  [/^officePartition$/, /^(89ABA2|99B8AC)$/],
  [/^booksRingBinder/, /^(gold|blue|dark|red|green|orange)$/],
];

const root = 'assets/3d/native';
const catalog = JSON.parse(fs.readFileSync(root + '/catalog.json'));
const result = {};
for (const id of Object.keys(catalog)) {
  const pattern = rules.find(([model]) => model.test(id))?.[1];
  if (!pattern) continue;
  const bytes = fs.readFileSync(root + '/' + id + '.glb');
  const end = 20 + bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, end));
  const groups = new Map();
  for (const node of gltf.nodes) {
    if (node.mesh === undefined) continue;
    for (const [index, primitive] of gltf.meshes[node.mesh].primitives.entries()) {
      const material = gltf.materials[primitive.material];
      const name = material.name.replace(/\.\d+$/, '');
      const paint = /kitchenChair(Windsor|Bistro)/.test(id) ? name === 'wood'
        : id.startsWith('catTree') ? name === ({ catTreePink: 'pink', catTreeBlue: 'blue', catTreeTan: 'wood' })[id]
        : id.startsWith('booksRingBinder') ? name === (id.endsWith('Yellow') ? 'gold' : id.slice(15).toLowerCase())
        : pattern.test(name);
      const accent = (/^kitchenModernInduction/.test(id) && /^(Oven control strip|Extractor canopy)$/.test(node.name))
        || (/^bed-house[AC]/.test(id) && /^(Upholstered headboard|Padded wing|Cloud bolster)/.test(node.name))
        || (id === 'bed-houseE' && node.name === 'Upper duvet');
      if (id.startsWith('officeStickyNote') && node.name !== 'Paper') continue;
      if ((!paint && !accent) || node.name.startsWith('Stored folded linen')) continue;
      if (!groups.has(primitive.material)) {
        const texture = material.pbrMetallicRoughness.baseColorTexture;
        let tint = [1,1,1];
        // Divide out the original dye in linear space. This retains woven
        // highlights, oak grain and fluting even when going from dark to light.
        if (texture) {
          const image = gltf.images[gltf.textures[texture.index].source];
          const view = gltf.bufferViews[image.bufferView];
          const start = end + 8 + (view.byteOffset ?? 0);
          const { channels } = await sharp(bytes.subarray(start, start + view.byteLength)).stats();
          tint = channels.slice(0,3).map(({ mean }) => +Math.pow((mean / 255 + .055) / 1.055, 2.4).toFixed(5));
        }
        groups.set(primitive.material, { tint, slots: [] });
      }
      const group = groups.get(primitive.material);
      group.slots.push(index ? [node.name, index] : node.name);
    }
  }
  if (groups.size) result[id] = [...groups.values()];
  else console.log('No material selected for', id);
}
fs.writeFileSync('constants/furniture-colors.json', '{\n' + Object.entries(result)
  .map(([id, parts]) => '  "' + id + '": ' + JSON.stringify(parts)).join(',\n') + '\n}\n');
console.log('Indexed paintable surfaces for', Object.keys(result).length, 'furniture models.');
await buildFurnitureMasks(result);
