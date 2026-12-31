/** Exercise free drag previews, drop validation, saved angles and legacy recovery. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
const cache = new Map();
function load(id) {
  const file = path.resolve(id.startsWith('@/') ? id.slice(2) : id);
  if (/\.(png|webp)$/.test(file)) return file;
  const resolved = fs.existsSync(file) ? file : ['.ts', '.json'].map(ext => file + ext).find(fs.existsSync);
  assert.ok(resolved, id);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module = { exports: {} }; cache.set(resolved, module);
  if (resolved.endsWith('.json')) module.exports = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  else vm.runInNewContext(ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, { module, exports: module.exports, require: load, performance, setTimeout });
  return module.exports;
}

const {storedRoomItems,createRoomPlacementDraft,withRoomPlacementDraft,applyRoomObjectEdits,roomFurnitureVersion}=load('@/utils/room-edit');
const {buildNativeRoomWorld,projectWorld,NATIVE_MODEL_CATALOG}=load('@/utils/native-room-world');
const {createRoomPlacementResolver,roomItemAnchor}=load('@/utils/room-item-placement');
const {roomSupport,roomSupportGroup,moveRoomSupportGroup,restoreRoomSupports,transformRoomObject}=load('@/utils/room-support');
const {normalizePlacedDecorations}=load('@/utils/room-placement');
const progress={bedsUnlocked:['brown','green'],toysUnlocked:['blueBall'],toyQuantities:{blueBall:3},decorationsUnlocked:['plantSmall'],decorationQuantities:{plantSmall:2}};
const plant={decorationId:'plantSmall',instanceId:'plant',offset:{x:0,y:0}};
const pet={homeRoomId:'livingRoom',bedId:'brown',roomBedOffset:{x:-.2,y:.3},placedToys:[{toyId:'blueBall',instanceId:'ball',offset:{x:0,y:0}}],placedDecorations:[plant],homeRooms:{livingRoom:{placedDecorations:[plant]},kitchen:{placedToys:[{toyId:'blueBall',instanceId:'kitchen-ball',offset:{x:0,y:0}}]}}};
assert.equal(storedRoomItems(pet,progress).find(i=>i.target.id==='blueBall').count,1,'Copies in other rooms consume inventory, current snapshot is counted once');
const version=roomFurnitureVersion(pet), draft=createRoomPlacementDraft({kind:'decoration',id:'plantSmall'});
const preview=withRoomPlacementDraft(pet,draft);
assert.equal(preview.placedDecorations.length,2);assert.equal(pet.placedDecorations.length,1);
assert.equal(roomFurnitureVersion(pet),version,'Staging cannot change persisted layout');
const committed=applyRoomObjectEdits(pet,[{instanceId:draft.item.instanceId,offset:{x:.3,y:.2},rotationDegrees:35}],['plant'],draft);
assert.equal(committed.placedDecorations.length,1);assert.equal(committed.placedDecorations[0].rotationDegrees,35);
assert.equal(storedRoomItems(committed,progress).find(i=>i.target.id==='plantSmall').count,1,'Replaced furniture returns to storage');
assert.equal(pet.placedDecorations[0].instanceId,'plant','The original snapshot remains an atomic Undo point');
const bedDraft=createRoomPlacementDraft({kind:'bed',id:'green'});
assert.equal(withRoomPlacementDraft(pet,bedDraft).bedId,'green');assert.equal(pet.bedId,'brown','Cancel keeps the existing bed');
assert.equal(applyRoomObjectEdits(pet,[{instanceId:'bed',offset:{x:.1,y:.2}}],[],bedDraft).bedId,'green');

const bedWithBall = { ...pet, placedToys: [{ ...pet.placedToys[0], support: { parentId: 'bed', position: [0,.5,0], heading: 0 } }] };
assert.equal(withRoomPlacementDraft(bedWithBall, bedDraft).placedToys[0].support, undefined);
assert.equal(applyRoomObjectEdits(bedWithBall, [], ['bed']).placedToys[0].support, undefined);
assert.equal(bedWithBall.placedToys[0].support.parentId, 'bed', 'Cancelling a bed replacement preserves the original arrangement');

const normalizedPet=applyRoomObjectEdits(pet,[]);
const bedMoved=applyRoomObjectEdits(normalizedPet,[{instanceId:'bed',offset:{x:.2,y:.3}}]);
assert.equal(bedMoved.placedToys,normalizedPet.placedToys,'Moving the bed preserves the toy collection');
assert.equal(bedMoved.placedDecorations,normalizedPet.placedDecorations,'Moving the bed preserves the decoration collection');
assert.equal(bedMoved.roomLayerOrder,normalizedPet.roomLayerOrder,'Movement preserves stacking order');
assert.equal(applyRoomObjectEdits(bedMoved,[{instanceId:'bed',offset:{...bedMoved.roomBedOffset}}]),bedMoved,'An unchanged drop preserves the room');
const plantMoved=applyRoomObjectEdits(normalizedPet,[{instanceId:'plant',offset:{x:.2,y:.3}}]);
assert.equal(plantMoved.placedToys,normalizedPet.placedToys,'Moving a decoration preserves toys');
assert.notEqual(plantMoved.placedDecorations,normalizedPet.placedDecorations);
assert.equal(applyRoomObjectEdits(plantMoved,[{instanceId:'plant',offset:{x:.2,y:.3}}]),plantMoved,'Unchanged item edits preserve the collection');
const supportedPet=applyRoomObjectEdits({...pet,placedDecorations:[plant,{...plant,instanceId:'child',support:{parentId:'plant',position:[0,1,0],heading:0}}]},[]);
const supportedAgain=applyRoomObjectEdits(supportedPet,[{instanceId:'child',offset:{x:0,y:0},support:{parentId:'plant',position:[0,1,0],heading:0}}]);
assert.equal(supportedAgain,supportedPet,'An equivalent support link preserves the item');
const movedChild=applyRoomObjectEdits(supportedPet,[{instanceId:'child',offset:{x:.1,y:.2},support:undefined}]);
assert.equal(movedChild.placedDecorations[0],supportedPet.placedDecorations[0],'Unedited items keep their references in a changed collection');
assert.equal(movedChild.placedDecorations[1].support,undefined,'Picking up a child still clears its saved support');
const detachedChild=applyRoomObjectEdits(supportedPet,[],['plant']);
assert.equal(detachedChild.placedDecorations.length,1);
assert.equal(detachedChild.placedDecorations[0].support,undefined,'Removing a parent still detaches its child');
assert.equal(detachedChild.placedToys,supportedPet.placedToys);

const input={width:390,height:420,petSize:80,sizeScale:1.15,toys:[],decorations:[
 {decorationId:'kitchenIslandOpenCart',instanceId:'island',offset:{x:0,y:0}},
 {decorationId:'lampShade',instanceId:'lamp',offset:{x:.4,y:.4},scale:.6}]};
// Pick available catalog models explicitly, avoiding fixture-only geometry.
input.decorations[0].decorationId='kitchenModernIslandNavy';
input.decorations[1].decorationId='lampTableMushroom';
const world=buildNativeRoomWorld(input);
assert.equal(world.objects.length,2);
const parent=world.objects.find(o=>o.instanceId==='island'), child=world.objects.find(o=>o.instanceId==='lamp');
const attached={...transformRoomObject(child,[parent.position[0]+.1,parent.max[1],parent.position[2]-.1]),supportId:parent.instanceId};
const before={...world,objects:[parent,attached]}, support=roomSupport(attached,parent);
const candidate=transformRoomObject(parent,[parent.position[0]+.25,parent.position[1],parent.position[2]+.2],parent.heading+Math.PI/2);
const group=moveRoomSupportGroup(before.objects,parent,candidate);
assert.equal(group.length,2);assert.equal(group[1].scale,attached.scale,'Moving a support never resizes its contents');
const restored=restoreRoomSupports([candidate,child],new Map([['lamp',support]]));
for(let axis=0;axis<3;axis++)assert.ok(Math.abs(restored[1].position[axis]-group[1].position[axis])<1e-8);
assert.ok(Math.abs(restored[1].heading-group[1].heading)<1e-8);
const resizedIsland = transformRoomObject(parent, candidate.position, candidate.heading, parent.scale * 1.3);
const resized = moveRoomSupportGroup([attached, parent], parent, resizedIsland);
assert.equal(resized[0], resizedIsland, 'The rotated and resized root stays first even if the lamp was drawn first');
assert.equal(resized[1].scale, attached.scale, 'Resizing the island preserves lamp size');
const attachment = roomSupport(resized[1], resizedIsland);
assert.ok(attachment.position.every((v, i) => Math.abs(v - support.position[i]) < 1e-8), 'The lamp keeps its local anchor');
assert.ok(Math.abs(attachment.heading - support.heading) < 1e-8);
assert.equal(roomSupportGroup(before.objects,['island']).length,2);
assert.equal(roomSupportGroup(before.objects,['lamp']).length,1,'Picking up a child does not move its parent');
const normalized=normalizePlacedDecorations([{...input.decorations[1],support}]);
assert.equal(normalized[0].support.parentId,'island');
assert.equal(normalizePlacedDecorations([{...input.decorations[1],support:{parentId:'island',position:[NaN,0,0],heading:0}}])[0].support,undefined);
const detached=applyRoomObjectEdits({...pet,placedDecorations:[{...plant,support:{...support,parentId:'other'}}]},[],['other']);
assert.equal(detached.placedDecorations[0].support,undefined,'Removing a missing parent cannot leave a dangling saved link');
const cycles=restoreRoomSupports(before.objects,new Map([['island',{parentId:'lamp',position:[0,0,0],heading:0}],['lamp',support]]));
assert.equal(cycles.length,2,'Malformed cyclic saves cannot recurse forever');
// A drop changes the moving item, not every stationary collision mesh.
const cachedResolver=load('@/utils/room-item-placement').createRoomPlacementResolverCache();
cachedResolver(world,['lamp']);
const meta=NATIVE_MODEL_CATALOG[parent.modelId], descriptor=Object.getOwnPropertyDescriptor(meta,'placementBoxes');
let geometryReads=0;
Object.defineProperty(meta,'placementBoxes',{configurable:true,get(){geometryReads++;return descriptor?.value;}});
try {
  cachedResolver({...world,objects:world.objects.map(object=>({...object,position:[...object.position]}))},['lamp']);
  assert.equal(geometryReads,0,'Unchanged obstacles reuse their indexed geometry across new world objects');
  cachedResolver({...world,objects:[transformRoomObject(parent,[parent.position[0]+.1,parent.position[1],parent.position[2]]),child]},['lamp']);
  assert.ok(geometryReads>0,'Moving an obstacle rebuilds its geometry');
} finally {
  if(descriptor)Object.defineProperty(meta,'placementBoxes',descriptor);else delete meta.placementBoxes;
}
const variants=[world.objects,
  [transformRoomObject(parent,[parent.position[0]+.3,parent.position[1],parent.position[2]]),child],
  [transformRoomObject(parent,parent.position,parent.heading+.4),child],
  [transformRoomObject(parent,parent.position,parent.heading,parent.scale*.8),child],
  [{...parent,collidable:false},child],
  [{...parent,supportId:'other',wallAxis:0},child],
  [{...parent,modelId:child.modelId},child],
  [child],world.objects];
for(const objects of variants){
  const changed={...world,objects},cached=cachedResolver(changed,['lamp']),fresh=createRoomPlacementResolver(changed,['lamp']);
  for(const x of [-1,0,1])for(const z of [-1,0,1]){
    const candidate=transformRoomObject(child,[x,child.position[1],z]);
    assert.equal(cached.canPlace(candidate),fresh.canPlace(candidate),'Cached collision legality matches a fresh resolver after edits');
    assert.equal(JSON.stringify(cached.feedback(candidate)),JSON.stringify(fresh.feedback(candidate)),'Cached blockers and boundaries stay current');
  }
}
const ignoreParent=cachedResolver(world,['island']);
assert.equal(JSON.stringify(ignoreParent.feedback(parent)),JSON.stringify(createRoomPlacementResolver(world,['island']).feedback(parent)),'Changing the selected item updates ignored obstacles');

const resolver=createRoomPlacementResolver(world,['lamp']);
const blocked=resolver.preview('lamp',roomItemAnchor(parent,390));
assert.ok(blocked);
assert.equal(JSON.stringify(world),JSON.stringify(buildNativeRoomWorld(input)),'Live validation never mutates saved world objects');
console.log('Verified stored inventory across rooms, draft cancellation, atomic replacement, bed staging, supported translation/rotation, persistence, detaching and malformed support recovery.');

// Execute the actual asynchronous draft effect without native assets or a device.
const stageSource=fs.readFileSync('hooks/use-stage-editor.ts','utf8');
const ast=ts.createSourceFile('use-stage-editor.ts',stageSource,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let effect;
function findEffect(node){if(ts.isCallExpression(node)&&node.expression.getText(ast)==='useEffect'&&node.arguments[0]?.getText(ast).includes('suggestionStarted.current'))effect=node.arguments[0].getText(ast);ts.forEachChild(node,findEffect);}
findEffect(ast);assert.ok(effect);
const code=ts.transpileModule(`(${effect})();`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
let frame,resolveSearch;
const effectContext={placementDraft:undefined,movingItem:undefined,roomVisible:true,viewport:{width:390},suggestionStarted:{current:undefined},suggestionAbort:{current:undefined},nativeWorld:world,editingObject:{value:undefined},
 AbortController,requestAnimationFrame:fn=>{frame=fn;return 1;},cancelAnimationFrame(){},markDecorationTiming(){},setPendingMove(){},setPlacementFeedback(){},setRoomPreview:(ref,value)=>{ref.value=value;},
 roomItemId:item=>item.kind==='bed'?'bed':item.instanceId,
 isCurtainDecorationId:()=>false,isWindowLightSource:()=>false,curtainAtWindow:()=>undefined,
 getPlacement:()=>({canPlace:()=>false,feedback:()=>({blockers:[],boundaries:[]}),nearestFreeAsync:()=>new Promise(resolve=>{resolveSearch=resolve;})})};
vm.runInNewContext(code,effectContext);assert.equal(frame,undefined,'Saved furniture never starts automatic fitting');
effectContext.placementDraft={item:{kind:'decoration',instanceId:'lamp'},target:{kind:'decoration',id:'lampTableMushroom'}};effectContext.movingItem=effectContext.placementDraft.item;
const cleanup=vm.runInNewContext(code,effectContext);frame();
const initialPreview=effectContext.editingObject.value;assert.equal(initialPreview.instanceId,'lamp','An initial preview exists while the suggestion searches');
cleanup();resolveSearch({...child,position:[9,9,9]});await Promise.resolve();await Promise.resolve();
assert.equal(effectContext.editingObject.value,initialPreview,'An interrupted search cannot overwrite the current preview');
console.log('Verified initial draft feedback before search completion and cancellation of late suggestions.');

const {restoreOwnedRoomLayout}=load('@/utils/room-edit');
const restoredBudget=restoreOwnedRoomLayout(pet,{...pet,placedToys:[pet.placedToys[0],{toyId:'blueBall',instanceId:'copy2',offset:{x:0,y:0}},{toyId:'blueBall',instanceId:'copy3',offset:{x:0,y:0}}]},progress);
assert.equal(restoredBudget.placedToys.length,2,'Restoring a layout respects the copy already used in the kitchen');
const providerSource=fs.readFileSync('contexts/GameProvider.tsx','utf8'),providerAst=ts.createSourceFile('Provider.tsx',providerSource,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let commitSource;
function findCommit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(providerAst)==='commitRoomEdit')commitSource=node.initializer.arguments[0].getText(providerAst);ts.forEachChild(node,findCommit);}
findCommit(providerAst);assert.ok(commitSource);
const context={saveRef:{current:{pet,progress,pendingWalletPurchases:[{id:'pending',kind:'decoration',itemId:'plantSmall',status:'pending',undo:{addedInstances:[]}}]}},placementDraft:{roomId:'livingRoom',draft},roomFurnitureVersion,storedRoomItems,applyRoomObjectEdits,setPlacementDraft(){},setSave:save=>{context.saveRef.current=save;}};
const commit=vm.runInNewContext(ts.transpileModule(`(${commitSource})`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
assert.equal(commit('kitchen',[],[],version),false,'A stale room cannot accept the edit');
assert.equal(commit('livingRoom',[{instanceId:draft.item.instanceId,offset:{x:.4,y:.2}}],[],version),true);
assert.equal(context.saveRef.current.pendingWalletPurchases[0].undo.addedInstances[0],draft.item.instanceId,'A placement made during confirmation remains identifiable on rejection');
assert.equal(commit('livingRoom',[],[],version),false,'A duplicate or stale callback cannot allocate a second draft');
context.saveRef.current={pet,progress:{...progress,decorationsUnlocked:[],decorationQuantities:{plantSmall:0}}};
assert.equal(commit('livingRoom',[],[],version),false,'A revoked purchase cannot be placed');
assert.equal(context.saveRef.current.pet,pet);
console.log('Verified save-layout inventory budgets, stale/duplicate commits, confirmation-time instance tracking and revoked drafts.');

const top=NATIVE_MODEL_CATALOG[parent.modelId].supportSurfaces[0];
const boardPoint=projectWorld([parent.position[0],parent.position[1]+top.max[1]*parent.scale,parent.position[2]],world.width);
const tooLarge=transformRoomObject(child,child.position,child.heading,parent.scale*10);
const surfaceAttempt=createRoomPlacementResolver({...world,objects:[parent,tooLarge]},['lamp']).preview('lamp',boardPoint);
assert.equal(surfaceAttempt.feedback.unsupportedSurfaceId,'island');
assert.equal(surfaceAttempt.accepted,false,'A too-large tabletop item cannot silently become a floor placement');
console.log('Verified explicit rejection of an object whose base does not fit the pointed-at surface.');

const {roomPlacementAccess}=load('@/utils/room-placement-access');
const {FLOOR_Y}=load('@/utils/native-room-world');
const empty=buildNativeRoomWorld({...input,decorations:[]});
const start=[0,FLOOR_Y,0];
assert.equal(roomPlacementAccess(empty,empty,start).blockedExit,false,'Clear room access is never rejected');
const sealed=buildNativeRoomWorld({...input,decorations:[{decorationId:'kitchenModernFridgeNavy',instanceId:'barrier',scale:2.2,offset:{x:0,y:0}}]});
const barrier=transformRoomObject(sealed.objects[0],[0,FLOOR_Y,0],0,20);
assert.equal(roomPlacementAccess(empty,{...empty,objects:[barrier]},start).blockedExit,true,'A layout with no reachable exit is rejected');
const feedingRoom=buildNativeRoomWorld({...input,decorations:[{decorationId:'bowlBlue',instanceId:'meal',offset:{x:.2,y:.3}}]});
const blockedMeal={...feedingRoom,objects:[...feedingRoom.objects,barrier]};
assert.ok(roomPlacementAccess(feedingRoom,blockedMeal,start).unreachable.includes('meal'),
  'Blocking a reachable bowl still warns the player');
assert.equal(roomPlacementAccess(blockedMeal,blockedMeal,start).unreachable.length,0,
  'An existing access issue should not be blamed on the new decoration');
console.log('Verified cat routes, exit blockage and warnings for newly unreachable items.');

const {ambiguousRoomItems}=load('@/utils/room-selection');
const tiny=buildNativeRoomWorld({...input,decorations:[],toys:[{toyId:'blueBall',instanceId:'a',offset:{x:0,y:0}},{toyId:'blueBall',instanceId:'b',offset:{x:.03,y:0}}]});
assert.equal(ambiguousRoomItems(tiny,'a',roomItemAnchor(tiny.objects[0],390),1).length,2,'Closely clustered small targets get a picture choice');
assert.equal(ambiguousRoomItems({...tiny,objects:[tiny.objects[0]]},'a',roomItemAnchor(tiny.objects[0],390),1).length,0,'A clear single target stays a direct tap');
console.log('Verified small-target ambiguity detection and direct selection for unambiguous taps.');

// A selected purchase must win over the sofa rendered in front of its outline.
const {selectedRoomItemAtPoint}=load('@/utils/room-selection');
let pickerSource;
function findEditingPicker(node){if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='pickEditingItem')pickerSource=node.initializer.getText(ast);ts.forEachChild(node,findEditingPicker);}
findEditingPicker(ast);assert.ok(pickerSource);
const shelfWorld=buildNativeRoomWorld({width:390,height:420,petSize:80,sizeScale:1.15,toys:[],decorations:[
 {decorationId:'livingShelvingA',instanceId:'shelf',offset:{x:0,y:0}},
 {decorationId:'sofaA',instanceId:'sofa',offset:{x:.2,y:0}}]});
const shelf=shelfWorld.objects.find(o=>o.instanceId==='shelf');
const pickContext={topDown:false,placementDraft:undefined,tapToMove:false,movingItem:{kind:'decoration',instanceId:'shelf'},editingObject:{value:shelf},
 selectedId:shelf.instanceId,selectedObject:shelf,selectedRoomItemAtPoint,viewport:{width:390,height:420},zoom:1,targetsSurface:()=>false,pickNativeItem:async()=> 'sofa'};
const pickEditing=vm.runInNewContext(ts.transpileModule(`(${pickerSource})`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,pickContext);
const shelfCenter=projectWorld(shelf.min.map((v,i)=>(v+shelf.max[i])/2),390);
assert.equal(await pickEditing({x:shelfCenter.x+195,y:shelfCenter.y+210}),'shelf','The selected shelf remains draggable through the foreground sofa');
assert.equal(await pickEditing({x:-500,y:-500}),'sofa','Touches outside selection still use native geometry');
pickContext.editingObject.value = undefined;
assert.equal(await pickEditing({x:shelfCenter.x+195,y:shelfCenter.y+210}),'shelf','The saved selection wins before a drag preview exists');
pickContext.topDown=true;
const overheadCenter=projectWorld(shelf.min.map((v,i)=>(v+shelf.max[i])/2),390,true);
assert.equal(await pickEditing({x:overheadCenter.x+195,y:overheadCenter.y+210}),'shelf','Overhead selection uses the projected wall bounds');
assert.equal(ambiguousRoomItems(tiny,'a',roomItemAnchor(tiny.objects[0],390,true),1,true).length,2,'Overhead ambiguity uses visible anchors');
pickContext.topDown=false;
const tableWorld=buildNativeRoomWorld({...input,decorations:[{decorationId:'kitchenDiningTable',instanceId:'table',offset:{x:0,y:.1},scale:1.6}]});
const dining=tableWorld.objects.find(o=>o.instanceId==='table');
const centerPoint=projectWorld(dining.min.map((v,i)=>(v+dining.max[i])/2),390);
const beside={x:centerPoint.x+30,y:centerPoint.y+12};
assert.ok(selectedRoomItemAtPoint(dining,beside,390,1));
const oldPicker=pickContext.pickNativeItem;
Object.assign(pickContext,{selectedId:'table',selectedObject:dining,pickNativeItem:async()=> 'chair'});
assert.equal(await pickEditing({x:beside.x+195,y:beside.y+210}),'chair','A visible chair is selectable near the edge of a selected table');
pickContext.pickNativeItem=async()=>undefined;
assert.equal(await pickEditing({x:beside.x+195,y:beside.y+210}),'table','Empty space inside the outline still grabs the selection');
Object.assign(pickContext,{selectedId:shelf.instanceId,selectedObject:shelf,pickNativeItem:oldPicker});
pickContext.editingObject.value = shelf;
pickContext.placementDraft = { item: pickContext.movingItem };
assert.equal(await pickEditing({x:-500,y:-500}), undefined, 'Tapping a destination preserves the new item, even over a different object');
assert.equal(await pickEditing({x:shelfCenter.x+195,y:shelfCenter.y+210}), 'shelf', 'The staged item can still be dragged');
pickContext.tapToMove=true;
assert.equal(await pickEditing({x:shelfCenter.x+195,y:shelfCenter.y+210}),undefined,'Tap destination mode does not capture furniture');
// Use a physically clear but visually occluded fixture. The low shelf is on
// the rear wall, with the sofa in front. Suggestion ranking must move it up.
const hiddenShelf=transformRoomObject(shelf,[0,.55,shelf.position[2]]);
const sofa=shelfWorld.objects.find(o=>o.instanceId==='sofa');
const frontSofa=transformRoomObject(sofa,[hiddenShelf.position[0]+.7,sofa.position[1],hiddenShelf.position[2]+.7]);
const hiddenWorld={...shelfWorld,objects:[hiddenShelf,frontSofa]};
const suggestionResolver=createRoomPlacementResolver(hiddenWorld,['shelf']);
assert.ok(suggestionResolver.canPlace(hiddenShelf),'Occluded starting shelf is physically legal');
const visibleSuggestion=await suggestionResolver.nearestFreeAsync(hiddenShelf,new AbortController().signal,true);
assert.ok(visibleSuggestion && suggestionResolver.canPlace(visibleSuggestion));
assert.notDeepEqual(visibleSuggestion.position,hiddenShelf.position,'A hidden initial shelf is not retained as the suggested pose');
assert.deepEqual(hiddenWorld.objects[1],frontSofa,'Finding the shelf never moves its sofa neighbor');
console.log('Verified selected shelf capture through the sofa, native picking outside selection, and visible legal suggestions without moving neighbors.');
