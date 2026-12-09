/** Temporary native test screen. No game progress, rewards or language writes. */
import { QuantityTaskScene } from "@/components/puzzle/QuantityTaskScene";
import { CompareTask } from "@/components/puzzle/CompareTask";
import { getPuzzlesByDifficulty } from "@/constants/puzzles";
import i18n from "@/i18n";
import type { ComparePuzzle, QuantityTaskModel } from "@/types/puzzle";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { I18nextProvider } from "react-i18next";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const comparison = getPuzzlesByDifficulty("en", "easy").find((p): p is ComparePuzzle => p.type === "compare")!;
function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ padding: 12, borderRadius: 12, backgroundColor: "#F3EEFF" }}><Text>{label}</Text></Pressable>;
}
export default function SceneFixture() {
  const router = useRouter();
  const [language] = useState(() => i18n.cloneInstance({ lng: "en" }));
  const [kind, setKind] = useState<"join" | "take_away" | "array" | "share" | "compare">("join");
  const [locked, setLocked] = useState(false);
  const [revision, setRevision] = useState(0);
  const [largeArray, setLargeArray] = useState(false);
  const [compareObject, setCompareObject] = useState<"mouse" | "carriage">("mouse");
  const [selected, setSelected] = useState<number | null>(null);
  if (!__DEV__) return <Redirect href="/" />;
  const counts = compareObject === "carriage" ? [12, 18] : largeArray ? [10, 4] : [6, 2];
  const comparePuzzle: ComparePuzzle = { ...comparison, payload: { object: compareObject, optionA: String(counts[0]), optionB: String(counts[1]) }, correctIndex: counts[0] > counts[1] ? 0 : 1 };
  const models: Record<"join" | "take_away" | "array" | "share", QuantityTaskModel> = {
    join: { kind: "join", left: 2, right: 2, object: "star" },
    take_away: { kind: "take_away", left: 8, right: 3, object: "star" },
    array: { kind: "array", rows: largeArray ? 12 : 3, columns: largeArray ? 5 : 4, object: "star" },
    share: { kind: "share", items: largeArray ? 31 : 18, groups: 4, object: largeArray ? "parcel" : "cookie" },
  };
  function change(next: typeof kind) { setKind(next); setLargeArray(false); setLocked(false); setSelected(null); setRevision(n=>n+1); }
  return <I18nextProvider i18n={language}><SafeAreaView style={{ flex: 1, backgroundColor: "#FFF5EB" }}>
    <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
      {/* Keep the fixture controls clear of the simulator’s floating developer button. */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingRight: 44 }}>
        <Button label="Add" onPress={()=>change("join")} /><Button label="Subtract" onPress={()=>change("take_away")} />
        <Button label="Rows" onPress={()=>change("array")} /><Button label="Share" onPress={()=>change("share")} />
        <Button label="Mice" onPress={()=>{setCompareObject("mouse");change("compare");}} />
        <Button label="Trains" onPress={()=>{setCompareObject("carriage");change("compare");}} />
      </View>
      {kind === "compare" ? <CompareTask puzzle={comparePuzzle} selectedIndex={selected} answered={locked} isCorrect={selected === comparePuzzle.correctIndex} onSelect={setSelected} />
        : <QuantityTaskScene key={kind+revision} model={models[kind]} disabled={locked} />}
      {kind === "array" ? <Button label="Use 12 rows" onPress={()=>{ setLargeArray(true); setLocked(false); setRevision(n=>n+1); }} /> : null}
      {kind === "share" ? <Button label="Use parcels" onPress={()=>{ setLargeArray(true); setLocked(false); setRevision(n=>n+1); }} /> : null}
      {kind === "compare" && compareObject === "mouse" ? <Button label="Larger mouse trays" onPress={()=>{ setLargeArray(true); setLocked(false); setSelected(null); }} /> : null}
      <Button label={locked ? "Unlock scene" : "Lock scene"} onPress={()=>setLocked(value=>!value)} />
      <Button label="Latviski" onPress={()=>void language.changeLanguage("lv")} />
      <Button label="English" onPress={()=>void language.changeLanguage("en")} />
      <Button label="Back to game" onPress={()=>router.replace("/")} />
    </ScrollView>
  </SafeAreaView></I18nextProvider>;
}
