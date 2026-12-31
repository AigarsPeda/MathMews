/** Exercise shop actions without changing the user's save or spending coins. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
const root = process.cwd(), cache = new Map();
let states = [], index = 0, game, events = [], purchaseResult = 'purchased', focusEffect;
const jsx = (type, props) => ({ type, props });
const react = {
  memo: component => component,
  useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  useMemo: fn => fn(), useCallback: fn => fn, useEffect() {}, useLayoutEffect: fn => fn(),
  useState: initial => { const i = index++; if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial;
    return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; },
  useRef: current => { const i = index++; return states[i] ??= { current }; },
};
function load(id) {
  if (id === 'react') return react;
  if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx };
  if (id === '@/services/store-catalog') return { refreshStoreCatalog: async () => false };
  if (id === 'react-i18next') return { useTranslation: () => ({ t: key => key }) };
  if (id === 'react-native') return { Platform: { OS:'web' }, View:'View', Text:'Text', Pressable:'Pressable', FlatList:'FlatList', ScrollView:'ScrollView', StyleSheet:{ create:s=>s }, useWindowDimensions:()=>({height:800}) };
  if (id === 'react-native-safe-area-context') return { SafeAreaView:'SafeAreaView', useSafeAreaInsets:()=>({top:0,bottom:0}) };
  if (id === 'expo-router') return { useFocusEffect: fn => { focusEffect=fn; }, useRouter:()=>({ dismissTo:route=>events.push(['route', route]) }) };
  if (id === 'expo-haptics') return {};
  if (id === '@/contexts/GameProvider') return { useGame:()=>game };
  if (id === '@/hooks/use-animation-activity') return { useAnimationActivity: () => ({ active: true, reduceMotion: false }) };
  if (id === '@/utils/scale') return { moderateScale:n=>n };
  if (id.startsWith('@/components/')) { const name=path.basename(id); return { [name]:name, IconText:'Text' }; }
  if (/\.(png|webp|mp4)$/.test(id)) return id;
  const file = id.startsWith('@/') ? path.join(root,id.slice(2)) : path.resolve(root,id);
  const resolved = fs.existsSync(file) ? file : ['.ts','.tsx','.json'].map(ext=>file+ext).find(fs.existsSync);
  assert.ok(resolved, id);
  if (resolved.endsWith('.json')) return JSON.parse(fs.readFileSync(resolved,'utf8'));
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module={exports:{}}; cache.set(resolved,module);
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(resolved,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,
    {module,exports:module.exports,require:load,setTimeout:()=>1,clearTimeout(){},Date,Math,Map,Set});
  return module.exports;
}
const StoreScreen = load('app/store.tsx').default;
const { roomDecorationEntry } = load('@/utils/room-decoration-entry');
const { createRoomPlacementDraft } = load('@/utils/room-edit');
function flatten(node) {
  if (typeof node?.type === 'function') return flatten(node.type(node.props));
  return !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(flatten) : [node,...flatten(node.props?.children)];
}
function render() { index=0; return flatten(StoreScreen()); }
function setup() {
  states=[]; events=[]; purchaseResult='purchased';
  game={ isReady:true,hasCompletedOnboarding:true,pet:{homeRoomId:'kitchen',placedDecorations:[{decorationId:'kitchenModernFloorShelfNavy',instanceId:'old-copy'}]},wallet:{coins:1000},progress:{roomsUnlocked:[],bedsUnlocked:[],toysUnlocked:[],decorationsUnlocked:[],skinsUnlocked:[]},recordInteraction() {},
    requestRoomDecoration:(target,roomId)=>events.push(['entry',target ? {roomId,item:createRoomPlacementDraft(target,game.pet).item} : roomDecorationEntry(game.pet)]) };
  for(const [kind,verb] of [['decoration','place'],['toy','place'],['bed','equip']]) {
    const name=kind[0].toUpperCase()+kind.slice(1);
    const commit=id=>{ const key=kind==='bed'?'bedsUnlocked':kind==='toy'?'toysUnlocked':'decorationsUnlocked';
      if(!game.progress[key].includes(id))game.progress[key].push(id);
      if(kind!=='bed'){const quantities=kind==='toy'?'toyQuantities':'decorationQuantities';game.progress[quantities]??={};game.progress[quantities][id]=(game.progress[quantities][id]??0)+1;}
    };
    game[`purchase${name}`]=async id=>{events.push(['buy',kind]);if(purchaseResult==='purchased'||purchaseResult==='queued')commit(id);return purchaseResult;};
    game[`${verb}${name}${kind==='bed'?'':'InRoom'}`]=()=>true;
  }
}
function card(tab,id) { const nodes=render();nodes.find(n=>n.type==='StoreTabBar').props.onChange(tab);return render().find(n=>n.type==='FlatList').props.renderItem({item:id}); }
for(const [kind,tab,id] of [['decoration','kitchen','kitchenModernFloorShelfNavy'],['toy','toys','orangeBall'],['bed','beds','brown']]) {
  setup();const roomBefore=JSON.stringify(game.pet),item=card(tab,id);await item.props.onBuy();
  assert.equal(JSON.stringify(game.pet),roomBefore,'Buying grants ownership without changing existing furniture');
  assert.equal(events[0][0],'buy');assert.equal(events[1][1].item.kind,kind);
  assert.equal(events[1][1].roomId,'kitchen');
  if(kind!=='bed')assert.notEqual(events[1][1].item.instanceId,'old-copy','A new draft never reuses an existing copy');
  assert.deepEqual(events[2],['route','/']);
  await item.props.onBuy();assert.equal(events.length,3,'A repeated tap during navigation cannot buy a second copy');
  setup();const previewCard=card(tab,id);previewCard.props.onPreview();
  await render().find(n=>n.type==='StorePreviewSheet').props.item.onBuy();
  assert.deepEqual(events.at(-1),['route','/'],'Preview purchases use the same handoff');
  setup();purchaseResult='queued';await card(tab,id).props.onBuy();
  assert.equal(events[1][1].item.kind,kind,'Locally saved purchases enter the editor before server confirmation');
  if(kind!=='bed')assert.ok(events[1][1].item.instanceId);
  assert.deepEqual(events[2],['route','/']);
  setup();purchaseResult='insufficient_funds';await card(tab,id).props.onBuy();
  assert.equal(events.length,1,'Failed purchases remain in the shop');
  setup();
  if(kind==='decoration'){game.progress.decorationsUnlocked=[id];game.progress.decorationQuantities={[id]:2};}
  const owned=card(tab,id);owned.props[kind==='bed'?'onEquip':'onPlace']();
  assert.equal(events[0][1].item.kind,kind,'Placing owned items enters the editor too');
  assert.deepEqual(events[1],['route','/']);
}
// Preview color follows a specific spare, even when the displayed model's
// original receipt is a different finish. It never issues another purchase.
setup();
const oldId = 'kitchenModernFloorShelfWhite';
game.progress.decorationsUnlocked = [oldId];
game.progress.decorationQuantities = { [oldId]:1 };
game.requestRoomDecoration = target => events.push(['entry',target]);
const shelf = card('kitchen', 'kitchenModernFloorShelfSage');
assert.equal(shelf.props.storedCount,1);
assert.ok(shelf.props.isOwned);
shelf.props.onPreview();
render().find(node => node.type === 'StorePreviewSheet').props.onPlace('rose');
assert.deepEqual(events.map(event => event[0]), ['entry','route']);
assert.equal(events[0][1].id,oldId);
assert.equal(events[0][1].furnitureColor,'rose');

setup();
game.requestRoomDecoration = target => events.push(['entry',target]);
const newTable = card('living','tableBlue');
newTable.props.onPreview();
const sheet = render().find(node => node.type === 'StorePreviewSheet').props;
await sheet.item.onBuy(newTable.props.price.amount,'honey');
assert.deepEqual(events.map(event => event[0]), ['buy','entry','route']);
assert.equal(events[1][1].furnitureColor, 'honey');
assert.equal(events[1][1].id, 'tableBlue');
for (const [tab, id, type, suffix] of [
  ['rooms', 'room2', 'Room', ''], ['colors', 'grey', 'Skin', 'Skin'], ['beds', 'brown', 'Bed', 'Bed'],
  ['toys', 'orangeBall', 'Toy', 'Toy'], ['kitchen', 'kitchenModernFloorShelfNavy', 'Decoration', 'Decoration'],
]) {
  for (const [result, message] of [
    ['insufficient_funds', 'needCoins' + suffix], ['price_changed', 'priceChanged'],
    ['unavailable', 'walletOffline'], ['not_for_sale', 'unavailable' + suffix],
  ]) {
    setup();
    game['purchase' + type] = async (itemId, cost) => {
      assert.equal(itemId, id);
      assert.equal(cost, price.kind === 'coins' ? price.amount : 0);
      return result;
    };
    const { price, onBuy } = card(tab, id).props;
    await onBuy();
    assert.equal(render().find(n => n.type === 'NotificationBanner').props.message, 'store.' + message);
    assert.deepEqual(events, [], 'An unsuccessful purchase never leaves the store');
  }
}
setup();const nodes=render();assert.equal(nodes.find(n=>n.type==='StoreTabBar').props.active,'kitchen','The shop starts in the current room category');
nodes.find(n=>n.type==='Pressable' && flatten(n).some(child=>child.props?.children==='store.decorateRoom')).props.onPress();
assert.equal(events[0][1].item,undefined,'The decoration shortcut opens the editor without buying or selecting an unrelated item');
assert.deepEqual(events[1],['route','/']);
console.log('Verified buy/place/preview handoffs, purchase failures, repeat-tap protection and current-room browsing.');

setup();
const shop = render();
assert.equal(shop.find(n => n.type === 'FlatList').props.initialNumToRender, 2, 'The first mount draws four cards');
const categories = shop.find(n => n.type === 'AppActionMenu').props;
const { DECORATION_STORE_CATEGORY_GROUPS, DECORATION_IDS_BY_STORE_TAB } = load('@/utils/decoration-store-sections');
assert.equal(categories.showSectionTitles, true);
assert.deepEqual(Array.from(categories.actions, a => a.section),
  Array.from(DECORATION_STORE_CATEGORY_GROUPS).flatMap(group => Array.from(group.tabs, () => group.titleKey)));
assert.deepEqual(Array.from(categories.actions, a => a.id).sort(), Object.keys(DECORATION_IDS_BY_STORE_TAB).sort());
assert.deepEqual(Array.from(categories.actions).filter(a => a.selected).map(a => a.id), ['kitchen']);
for (const action of categories.actions) {
  action.onPress();
  const updated = render();
  assert.equal(updated.find(n => n.type === 'StoreTabBar').props.active, action.id);
  const { modelCopies } = load('@/utils/furniture-models');
  const model = id => modelCopies(id)[0];
  const cards = Array.from(updated.find(n => n.type === 'FlatList').props.data);
  const expected = new Set(Array.from(DECORATION_IDS_BY_STORE_TAB[action.id], model));
  assert.deepEqual(cards.map(model), [...expected], 'Each model appears once, in category order');
  assert.equal(updated.find(n => n.type === 'AppActionMenu').props.actions.find(a => a.selected).id, action.id);
}
setup();render();game.pet={...game.pet,homeRoomId:'bedroom'};render();focusEffect();
assert.equal(render().find(n=>n.type==='StoreTabBar').props.active,'bedroom','A prefetched shop opens in the current room category');
console.log('Verified bounded first card mount, all grouped category actions and their selected states, and fresh category selection after prefetch.');

const catalog=load('@/utils/store-catalog');
const saleItem=(kind,item_id)=>({kind,item_id,base_price:40,sale_price:30,sale_starts_at:null,sale_ends_at:null,sale_label:'Autumn sale'});
setup();catalog.acceptStoreCatalog({server_time:new Date().toISOString(),items:[saleItem('room','room2')]});
let discovery=render();
assert.equal(discovery.find(n=>n.type==='StoreTabBar').props.active,'kitchen');
discovery.find(n=>n.props?.accessibilityRole==='checkbox').props.onPress();
discovery=render();
const saleBanner=discovery.find(n=>n.type==='StoreSaleBanner');
assert.ok(saleBanner,'Room offers are discoverable while browsing Decor');
saleBanner.props.onOpenSale(saleBanner.props.sales[0]);
discovery=render();
assert.equal(discovery.find(n=>n.type==='StoreTabBar').props.active,'rooms');
assert.ok(discovery.find(n=>n.type==='FlatList').props.data.includes('room2'),'View deals clears Owned so unowned offers are visible');
assert.equal(events.length,0,'Discovering offers never buys an item');
setup();catalog.acceptStoreCatalog({server_time:new Date().toISOString(),items:[{...saleItem('decoration','kitchenModernFloorShelfNavy'),sale_price:1}]});
discovery=render();discovery.find(n=>n.type==='StoreTabBar').props.onChange('living');
discovery=render();const decorBanner=discovery.find(n=>n.type==='StoreSaleBanner');
decorBanner.props.onOpenSale(decorBanner.props.sales[0]);
assert.ok(render().find(n=>n.type==='FlatList').props.data.includes('kitchenModernFloorShelfNavy'),'Decor offers open a category that contains the discounted item');
catalog.acceptStoreCatalog({server_time:new Date().toISOString(),items:[{...saleItem('room','room2'),sale_price:null}]});
assert.equal(render().some(n=>n.type==='StoreSaleBanner'),false,'The banner disappears when no active offers remain');
console.log('Verified cross-category sale discovery, Owned filter reset, relevant decor destinations and no purchase side effects.');
setup();
game.pet.homeRoomId = 'diningRoom';
let finishTree;
game.purchaseDecoration = () => new Promise(resolve => { finishTree = resolve; });
const buyingTree = card('living','winterTree').props.onBuy();
game.pet = { ...game.pet, homeRoomId: 'livingRoom' };
render();
finishTree('purchased');
await buyingTree;
assert.equal(events[0][1].item.decorationId,'winterTree');
assert.equal(events[0][1].roomId,'diningRoom','Preserve the purchase destination across a delayed store response');
assert.deepEqual(events[1],['route','/']);

setup();let finishPurchase;
game.purchaseToy=()=>{events.push(['buy','toy']);return new Promise(resolve=>{finishPurchase=resolve;});};
const repeatCard=card('toys','blueBall'),firstTap=repeatCard.props.onBuy();
await repeatCard.props.onBuy();
assert.equal(events.length,1,'Rapid taps before local persistence create only one purchase intent');
assert.ok(render().some(node=>node.props?.accessibilityRole==='alert' && node.props.children==='store.preparingPurchase'),'Buying gives immediate visible progress');
finishPurchase('queued');await firstTap;
assert.equal(events.filter(event=>event[0]==='buy').length,1);
console.log('Verified immediate purchase feedback and repeat-tap protection while persistence is pending.');

setup();
game.progress.toysUnlocked = ['blueBall'];
game.progress.toyQuantities = { blueBall: 1 };
game.pet.homeRooms = { bedroom: { placedToys: [{ toyId: 'blueBall', instanceId: 'bedroom-ball' }] } };
let ball = card('toys', 'blueBall');
assert.equal(ball.props.storedCount, 0, 'A copy placed in another room is unavailable');
ball.props.onPreview();
assert.equal(render().find(node => node.type === 'StorePreviewSheet').props.onPlace, undefined);
game.progress.toyQuantities = { blueBall: 2 };
ball = card('toys', 'blueBall');
assert.equal(ball.props.storedCount, 1);
render().find(node => node.type === 'StorePreviewSheet').props.onPlace();
assert.deepEqual(events.map(event => event[0]), ['entry', 'route'], 'Placing a spare from an open preview never starts a purchase');

setup();
game.progress.roomsUnlocked = ['room1', 'room3', 'wall5', 'floor6'];
game.pet = { ...game.pet, roomId: 'room3', wallId: 'room5', floorId: 'room6' };
const finishes = load('@/utils/room-finishes');
const groups = load('@/utils/room-store');
const styles = load('@/constants/cat-rooms').CAT_ROOM_IDS;
const swatches = load('@/constants/finish-swatches').FINISH_SWATCHES;
for (const section of ['wall', 'floor']) {
  const all = groups.roomStoreItems(section, 'all', game.progress.roomsUnlocked, false);
  assert.equal(all.length, styles.length);
  const filtered = Array.from(groups.FINISH_FILTERS[section]).slice(1).flatMap(filter =>
    Array.from(groups.roomStoreItems(section, filter, game.progress.roomsUnlocked, false)));
  assert.deepEqual(filtered.sort(), Array.from(all).sort());
  for (const id of all) assert.ok(fs.existsSync(path.join(root, swatches[id].slice(2))));
}
for (const wall of styles) for (const floor of styles) {
  const previous = finishes.equipRoomProduct(game.pet, finishes.roomProduct('wall', wall));
  const preview = finishes.roomSurfaces(previous, finishes.roomProduct('floor', floor));
  assert.equal(preview.wall, wall);
  assert.equal(preview.floor, floor);
  assert.equal(previous.floorId, 'room6', 'Preview must not change the saved floor');
}
assert.ok(!groups.roomStoreItems('room','all',game.progress.roomsUnlocked,false).includes('room5'));
assert.equal(card('rooms','wall3').props.isOwned, true);
assert.equal(card('rooms','wall5').props.isEquipped, true);
assert.equal(card('rooms','wall6').props.isOwned, false);
render().find(n=>n.props?.testID==='finish-section-floor').props.onPress();
assert.equal(card('rooms','floor6').props.isEquipped, true);
assert.equal(card('rooms','floor5').props.isOwned, false);
render().find(n=>n.props?.accessibilityRole==='checkbox').props.onPress();
assert.deepEqual(Array.from(render().find(n=>n.type==='FlatList').props.data).sort(), ['floor1','floor3','floor6']);
console.log('Verified independent wall and floor filters, previews, swatches, set ownership and equipped states.');

for (const room of ['livingRoom', 'diningRoom', 'kitchen']) {
  setup();
  game.pet.homeRoomId = room;
  await card('windows', 'windowPlain').props.onBuy();
  assert.ok(game.progress.decorationsUnlocked.includes('windowPlain'));
  assert.deepEqual(events, [['buy', 'decoration']], 'Keep the purchased window in storage for ' + room);
  card('windows', 'windowPlain').props.onPlace();
  assert.equal(events.length, 1, 'No placement draft on a partition');
}
setup();
game.pet.homeRoomId = 'office';
await card('windows', 'windowPlain').props.onBuy();
assert.equal(events[1][1].item.decorationId, 'windowPlain');
console.log('Verified window purchases and placement stay separate in the open living area.');

// Suggestions can be previewed from another room without spending or moving
// anything. Only an explicit purchase opens the intended room's editor.
for (const [id, destination, owned] of [
  ['tvBigAniA', 'livingRoom', []],
  ['bathroomBathAni', 'bathroom', ['officeTvOff']],
]) {
  setup();
  Object.assign(game.progress, { starterSuggestions: true, decorationsUnlocked: owned });
  render().find(node => node.props?.testID === 'starter-suggestion').props.onPress();
  const sheet = render().find(node => node.type === 'StorePreviewSheet');
  assert.equal(sheet.props.item.id, id);
  assert.equal(sheet.props.pet.homeRoomId, destination);
  assert.equal(game.pet.homeRoomId, 'kitchen');
  assert.deepEqual(events, []);
  await sheet.props.item.onBuy();
  assert.equal(events[1][1].roomId, destination);
  assert.equal(events[1][1].item.decorationId, id);
}
setup();
const suggestion = () => render().find(node => node.props?.testID === 'starter-suggestion');
assert.equal(suggestion(), undefined);
Object.assign(game.progress, { starterSuggestions: true, decorationsUnlocked: ['tvBigAniB', 'bathroomShowerSpa'] });
game.progress.storeGoal = { kind: 'decoration', id: 'deskOffice' };
assert.equal(suggestion(), undefined);
game.progress.storeGoal = undefined;
suggestion().props.onPress();
assert.equal(render().find(node => node.type === 'StorePacks').props.featured, 'suiteModernKitchen');
assert.deepEqual(events, []);
const { starterSuggestion } = load('@/utils/store-goal');
assert.equal(starterSuggestion({ ...game.progress, packsOwned: ['suiteKitchen'] }), undefined);
assert.equal(starterSuggestion({ ...game.progress, starterSuggestions: false }), undefined);
console.log('Verified optional starter suggestions, room previews, purchase destinations and personal goal priority.');
