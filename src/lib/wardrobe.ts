// Verified against the two Miitomo GLBs and bundled clothing archive.
// Keys are outfit[.alternate]. Each part is [rig/]mesh[=mask[+overlay]].
// An omitted mask shares the mesh name. Use @ for literal file stems and ! for untinted artwork.
const wardrobe: Record<string, string> = {
  0: "m/ShirtNormal=ShirtLongsleeve f/ShirtDress=DressTop f/ArmsNormal=ArmsLongsleeve Pants",
  "0.0": "m/ShirtNormal=ShirtLongsleeve f/ShirtDress=DressTop f/ArmsNormal=ArmsLongsleeve Shorts",
  "0.1": "m/ShirtNormal=ShirtLongsleeve f/ShirtDress=DressTop f/ArmsNormal=ArmsLongsleeve PantsB",
  1: "m/ShirtShortsleeve=ShirtTop f/ShirtDress=DressTop ArmsShortsleeve=ShortsleeveArms Shorts",
  "1.0": "m/ShirtShortsleeve=ShirtTop f/ShirtDress=DressTop ArmsShortsleeve=ShortsleeveArms Pants",
  "1.1": "m/ShirtShortsleeve=ShirtTop f/ShirtDress=DressTop ArmsShortsleeve=ShortsleeveArms PantsB",
  "1.2": "m/ShirtShortsleeve=ShirtTop f/ShirtDress=DressTop ArmsShortsleeve=ShortsleeveArmsUndershirt PantsB",
  2: "m/ShirtNormal=Tank f/ShirtDress=TankDress f/ArmsNormal=@EmptyTex Shorts=ShortsFlipFlops",
  "2.0": "m/ShirtNormal=Tank f/ShirtDress=TankDress f/ArmsNormal=@EmptyTex Pants",
  "2.1": "m/ShirtNormal=Tank f/ShirtDress=TankDress f/ArmsNormal=@EmptyTex PantsB",
  3: "m/ShirtHoodie=Top f/ShirtDress=Top ArmsHoodie=HoodieArms PantsB Hoodie=Hood",
  4: "ShirtLongsleeve=SuitTop ArmsLongsleeve=SuitArms Pants f/SkirtLong=LongSkirt",
  5: "ArmsShortsleeve=ShortsleeveArms m/ShirtShortsleeveIn=PajamasTop f/ShirtDress=PajamasTopF PantsC=PajamasBottoms",
  "5.0": "ArmsShortsleeve=ShortsleeveArms m/ShirtShortsleeve=PajamasTop f/ShirtShortsleeveIn=PajamasTop PantsC=PajamasBottoms",
  6: "m/ShirtShortsleeve=TableTennisTopM f/ShirtDress=TableTennisTopF ArmsShortsleeve=TableTennisArms Shorts=TableTennisShorts",
  "6.0": "m/ShirtShortsleeve=TableTennisTopM f/ShirtDress=TableTennisTopF ArmsShortsleeve=TableTennisArms Shorts=TableTennisShorts",
  7: "m/ShirtShortsleeveIn=OverallsMTop m/ArmsHoodie=OverallsMArms m/PantsC=OverallsMLegs f/OverallsShirt=OverallsFBody f/OverallsArms=OverallsFArms",
  8: "m/ShirtLongsleeve=LeatherJacketTop f/ShirtDress=LeatherJacketDress m/ArmsLongsleeve=LongsleeveArms f/ArmsNormal=ArmsLongsleeve Pants",
  "8.0": "m/ShirtLongsleeve=LeatherJacketTop f/ShirtDress=LeatherJacketDress m/ArmsLongsleeve=LongsleeveArms f/ArmsNormal=ArmsLongsleeve PantsB",
  9: "ShirtShortsleeve=CleatsArmsTop ArmsShortsleeveB=CleatsArmsTop m/Shorts f/Skirt=ShortSkirt",
  10: "ShirtShortsleeveIn=CowboyTop ArmsNormal=CowboyArms CowboyPants CowboyExtras",
  11: "ShirtLongsleeve=ButtonTop HoodieB=ButtonHood ArmsLongsleeveB=ButtonArms PantsD=ButtonPants",
  12: "KungFuPants KungFuShirt=KungFuTop KungFuArms",
  13: "JesterPants JesterShirt=JesterTop JesterArms JesterHood",
  14: "ParadePants ParadeTop ParadeArms ParadeExtra",
  15: "RoyalArms f/RoyalBow RoyalBoots RoyalExtras RoyalLegs=RoyalPants m/RoyalShirt f/RoyalDress",
  "15.0": "RoyalArms f/RoyalBow RoyalBoots RoyalExtrasAlt=AristocratExtras RoyalLegs=RoyalPants m/RoyalShirt f/RoyalDress",
  16: "m/ShirtShortsleeve=TurtleneckTop f/ShirtDress=Top Pants=TurtleneckPants ArmsHoodie=TurtleneckArms TurtleneckHood=Top",
  "16.0": "m/ShirtShortsleeve=TurtleneckTop f/ShirtDress=Top PantsB ArmsHoodie=TurtleneckArms TurtleneckHood=Top",
  17: "RoyalArms=AristocratArms RoyalBoots RoyalExtrasAlt=AristocratExtras RoyalPants=AristocratPants m/RoyalShirt=AristocratShirt f/RoyalDress=AristocratDress",
  18: "Adventure m/ArmsShortsleeveB=AdventureArmsShortsleeveB f/ArmsNormal=@EmptyTex ShirtShortsleeveIn=AdventureShirtShortsleeveIn",
  19: "RobeArms RoyalBoots=RobeShoes RoyalExtrasAlt2=RobeBow RoyalPants=RobePants m/RoyalShirt=RobeTop f/RoyalDress=RobeDress",
  "19.0": "RobeArms RoyalBoots=RobeShoes RoyalExtrasAlt2=RobeBow RoyalPants=RobePants m/RoyalShirt=RobeTopAlt f/RoyalDress=RobeDress",
  20: "ShirtShortsleeveIn=Top ArmsNormal=Top Pants=SwordplayPants SwordplayExtras",
  21: "ArmsNormal=StarArms StarExtras StarPants StarShirt=StarTop",
  22: "ArmsNormal=ShirtLongDressArms ShirtC=ShirtLongDressTop",
  23: "ArmsShortsleeveB=StripeShirt m/ShirtShortsleeve=StripeShirt f/ShirtDress=StripeDress Pants=StripePants",
  "23.0": "ArmsShortsleeveB=StripeShirt m/ShirtShortsleeve=StripeShirt f/ShirtDress=StripeDress Shorts",
  24: "ArmsHoodie=PlaidArms ShirtShortsleeve=PlaidShirt Pants=StripePants",
  "24.0": "ArmsHoodie=PlaidArms ShirtShortsleeve=PlaidShirt PantsB",
  25: "ArmsNormal=LabCoatArms RoyalShirt=LabCoatShirt Pants=LabCoatPants",
  26: "ArmsShortsleeveB=@PrisonShirt PantsC=@PrisonPants PrisonExtras=@PrisonExtras ShirtShortsleeveIn=@PrisonShirt",
  "26.0": "ArmsNormal=ArmsLongsleeve PantsC=@PrisonPants PrisonExtras=@PrisonExtras ShirtShortsleeveIn=@PrisonShirt",
  27: "Pants=@GardenPants ArmsShortsleeveB=@GardenShirt ShirtShortsleeve=@GardenShirt",
  28: "ArmsNormal=@TunicArms ShirtShortsleeve=@TunicShirt Pants=@TunicPants",
  29: "ArmsLongsleeveB=@SweaterArms Pants=@SweaterPants ShirtLongsleeve=@SweaterShirt TurtleneckHood=@SweaterHood",
  30: "ShirtLongsleeve=WinterShirt HoodieB=WinterHood ArmsLongsleeve=WinterArms PantsB=WinterPantsB",
  31: "ShirtShortsleeveIn=TravelerShirt TravelerExtras TravelerArms TravelerPants",
  "31.0": "ShirtShortsleeveIn=TravelerShirtAlt TravelerExtras TravelerArms=TravelerArmsAlt TravelerPants",
  "31.1": "ShirtShortsleeveIn=TravelerShirtAlt2 TravelerExtras TravelerArms=TravelerArmsAlt2 TravelerPants",
  32: "ArmsNormal=ChefArms ChefBoots=ChefAll ChefCuffs=ChefAll ChefExtras=ChefAll ChefShirt=ChefAll m/ChefPants=ChefAll f/ChefDress=ChefAll",
  33: "Pants=PoloPants ArmsNormal=PoloArms ShirtShortsleeveIn=PoloShirt",
  "33.0": "Pants=PoloPants ArmsShortsleeveB=AdventureArmsShortsleeveB ShirtShortsleeveIn=PoloShirt",
  "33.1": "Pants=PoloPants ArmsNormal=PoloArms ShirtShortsleeveIn=PoloShirt PoloMisc=PoloJacket",
  34: "ArmsNormal=BaseballArms Pants=BaseballPants ShirtShortsleeveIn=BaseballTop",
  35: "RoyalShirt=TCTop PantsC=TCPants HoodieC=TCHood ArmsHoodie=TCArms",
  36: "StarShirt=PirateShirt PantsC=PiratePants PrisonExtras=PirateExtras ArmsHoodie=PirateArms",
  37: "f/ShirtZombieF=ZombieTopF m/ShirtZombieM=ZombieTop ArmsZombie=ZombieArms Pants=ZombiePants",
  38: "ArmsNormal=SkydivingArms Pants=SkydivingPants SkydivingExtras ShirtShortsleeveIn=SkydivingTop",
  39: "m/ShirtShortsleeve=CyclingTop f/ShirtDress=CyclingTopF ArmsNormal=@EmptyTex Shorts=CyclingShorts",
  40: "ArmsShortsleeveB=GolfArms Pants=GolfPants PrisonExtras=GolfExtras ShirtShortsleeveIn=GolfTop",
  41: "Referee=RefereeExtras! ArmsShortsleeveB=RefereeArms ShirtShortsleeveIn=RefereeTop Shorts=RefereeShorts PrisonExtras=Top",
  42: "ArmsShortsleeveB=BasketballArms ShirtShortsleeve=BasketballTop m/Pants=BasketballPants f/Shorts=BasketballShorts",
  43: "ShirtShortsleeveIn=SuperShirt SuperArms SuperExtras SuperPants",
  44: "ArmsNormal=RaincoatArms HoodieB=RaincoatHood RaincoatPants RaincoatShirt",
  45: "ArmsHoodieB=SweaterArms ShirtShortsleeve=SweaterShirt PantsD=SweaterPants SweaterHood",
  "45.0": "ArmsHoodieB=SweaterArms ShirtShortsleeve=SweaterShirtSeal PantsD=SweaterPants SweaterHood",
  46: "ArmsNormal=SpaceTop ShirtShortsleeveIn=SpaceTop PantsAlt=SpacePants",
  47: "RobeArms ShirtShortsleeve=Hoodie2Top+Hoodie2TopO HoodieD=Hoodie2Top+Hoodie2TopO Hoodie2Pants Hoodie2Shoes=Hoodie2Shoes+Hoodie2ShoesO",
  "47.0": "RobeArms ShirtShortsleeve=Hoodie2TopAlt+Hoodie2TopAltO HoodieD=Hoodie2TopAlt+Hoodie2TopAltO Hoodie2Pants Hoodie2Shoes=Hoodie2Shoes+Hoodie2ShoesO",
  "47.1": "ArmsHoodie=HoodieArms ShirtShortsleeve=Hoodie2Top+Hoodie2TopO HoodieD=Hoodie2Top+Hoodie2TopO Hoodie2Pants Hoodie2Shoes=Hoodie2Shoes+Hoodie2ShoesO",
  "47.2": "ArmsHoodie=HoodieArms ShirtShortsleeve=Hoodie2TopAlt+Hoodie2TopAltO HoodieD=Hoodie2TopAlt+Hoodie2TopAltO Hoodie2Pants Hoodie2Shoes=Hoodie2Shoes+Hoodie2ShoesO",
  48: "ArmsShortsleeve=VacationTop ShirtShortsleeve=VacationTop VacationHood=VacationTop Shorts=TableTennisShorts",
  49: "RobeArms=HexArms ParadeTop=HexTop PantsB=HexPants",
  50: "JesterShirt=SwirlTop KungFuPants=SwirlPants RobeArms=SwirlArms RoyalExtrasAlt2=RobeBow",
  51: "ArmsNormal=@EmptyTex PoloMisc=CheckerPolo ShirtShortsleeveIn=CheckerTop Shorts",
  52: "ArmsNormal=WalkingArms Pants=WalkingPants+WalkingPantsO ShirtShortsleeve=Top+WalkingTopO SweaterHood=Top+WalkingHoodO",
  "52.0": "f/ShirtDress=Walking2Dress m/ShirtShortsleeve=Walking2Top Shorts=Walking2Shorts WalkingNecklace=Walking2NecklaceU+Walking2NecklaceO WalkingCuffs=Walking2Top ArmsShortsleeveB=Walking2Top",
  "52.1": "f/ShirtDress=Walking2Dress+Walking3DressO m/ShirtShortsleeve=Walking2Top+Walking3TopO Shorts=Walking3Shorts ArmsShortsleeveB=Walking2Top",
  "52.2": "f/ShirtDress=Walking2Dress m/ShirtShortsleeve=Walking2Top Shorts=Walking2Shorts+Walking4ShortsO ArmsNormal=Walking2Top",
  "52.3": "ArmsHoodieB=Walking5Top HoodieB=Walking5Hood PantsB=Walking5Pants ShirtHoodie=Walking5Top WalkingPack=Walking5Pack_N+Walking5Pack_O",
  53: "ArmsShortsleeve=OverallsBArms Hoodie=OverallsBHood ShirtShortsleeveIn=OverallsBTop PantsD=OverallsBPants",
  "53.0": "ArmsHoodie=HoodieArms2 Hoodie=OverallsBHood ShirtShortsleeveIn=OverallsBTop PantsD=OverallsBPants",
  54: "ArmsHoodieB=VampireArms PantsAlt=VampirePants ShirtShortsleeveIn=VampireTop VampireExtras",
  55: "CasualCuffs=CasualTop CasualExtras=CasualTop CasualTop CasualPants",
};

function selection(outfit: number, variant?: number) {
  return variant === undefined ? wardrobe[outfit] : wardrobe[outfit + "." + variant];
}

export function hasOutfit(outfit?: number, variant?: number) {
  return outfit !== undefined && !!selection(outfit, variant);
}

function filename(mask: string) {
  return (mask.startsWith("@") ? mask.slice(1) : "Studio" + mask) + ".webp";
}

export function garments(female: boolean, outfit?: number, variant?: number) {
  if (outfit === undefined) return [];
  // Unknown alternates retain the base outfit and the import warning.
  const row = selection(outfit, variant) ?? wardrobe[outfit];
  if (!row) return [];
  const parts = [];
  for (const entry of row.split(" ")) {
    if (entry.startsWith(female ? "m/" : "f/")) continue;
    const [name, layers = name] = entry.replace(/^[mf]\//, "").split("=");
    const [mask, overlay] = layers.split("+");
    parts.push({
      name, mask: filename(mask.replace(/!$/, "")), untinted: mask.endsWith("!"),
      overlay: overlay && filename(overlay),
    });
  }
  return parts;
}
