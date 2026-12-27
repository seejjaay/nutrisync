// Generated from USDA FoodData Central, SR Legacy (public domain), fetched 2026-12-27.
// Per portion, calculated from the per-100 g figures. Approximate. null means USDA lists no value.

export type Food = {
  id: string;
  name: string;
  group: "Grains" | "Protein" | "Vegetables" | "Fruit" | "Dairy" | "Drinks";
  portion: string;
  allergens: string[];
  calories: number;
  sugarG: number | null;
  sodiumMg: number | null;
  /** The USDA FoodData Central record these numbers come from. */
  usda?: number;
  /** Added by the clinic's own care team. */
  own?: boolean;
};

export const FOODS: Food[] = [
  { id: "white-rice", name: "White rice, cooked", group: "Grains", portion: "about 1 cup (160 g)", allergens: [], calories: 208, sugarG: 0.1, sodiumMg: 2, usda: 168878 },
  { id: "brown-rice", name: "Brown rice, cooked", group: "Grains", portion: "about 1 cup (160 g)", allergens: [], calories: 197, sugarG: 0.4, sodiumMg: 6, usda: 169704 },
  { id: "oatmeal", name: "Oatmeal, cooked in water", group: "Grains", portion: "about 1 cup (234 g)", allergens: [], calories: 166, sugarG: 0.6, sodiumMg: 9, usda: 173905 },
  { id: "wheat-bread", name: "Wheat bread", group: "Grains", portion: "2 slices (60 g)", allergens: ["wheat"], calories: 164, sugarG: 3.4, sodiumMg: 284, usda: 172686 },
  { id: "egg-noodles", name: "Egg noodles, cooked", group: "Grains", portion: "about 1 cup (160 g)", allergens: ["wheat","egg"], calories: 221, sugarG: 0.6, sodiumMg: 8, usda: 169732 },
  { id: "corn", name: "Corn, boiled", group: "Grains", portion: "1 small ear (100 g)", allergens: [], calories: 96, sugarG: 4.5, sodiumMg: 1, usda: 169999 },
  { id: "sweet-potato", name: "Sweet potato (camote), boiled", group: "Grains", portion: "1 medium (150 g)", allergens: [], calories: 114, sugarG: 8.6, sodiumMg: 41, usda: 168484 },
  { id: "milkfish", name: "Milkfish (bangus), cooked", group: "Protein", portion: "1 palm-sized piece (100 g)", allergens: ["fish"], calories: 190, sugarG: null, sodiumMg: 92, usda: 171995 },
  { id: "tilapia", name: "Tilapia, cooked", group: "Protein", portion: "1 palm-sized piece (100 g)", allergens: ["fish"], calories: 128, sugarG: 0, sodiumMg: 56, usda: 175177 },
  { id: "mackerel", name: "Spanish mackerel, cooked", group: "Protein", portion: "1 palm-sized piece (100 g)", allergens: ["fish"], calories: 158, sugarG: null, sodiumMg: 66, usda: 173674 },
  { id: "sardines", name: "Sardines in tomato sauce, canned", group: "Protein", portion: "about 1 small can (90 g)", allergens: ["fish"], calories: 167, sugarG: 0.4, sodiumMg: 373, usda: 175140 },
  { id: "shrimp", name: "Shrimp, cooked", group: "Protein", portion: "about 8 pieces (85 g)", allergens: ["shellfish"], calories: 84, sugarG: null, sodiumMg: 94, usda: 175180 },
  { id: "chicken-breast", name: "Chicken breast, roasted, no skin", group: "Protein", portion: "1 palm-sized piece (100 g)", allergens: [], calories: 165, sugarG: 0, sodiumMg: 74, usda: 171477 },
  { id: "beef-loin", name: "Beef loin, cooked", group: "Protein", portion: "1 small piece (85 g)", allergens: [], calories: 213, sugarG: 0, sodiumMg: 48, usda: 168720 },
  { id: "boiled-egg", name: "Egg, hard-boiled", group: "Protein", portion: "1 egg (50 g)", allergens: ["egg"], calories: 78, sugarG: 0.6, sodiumMg: 62, usda: 173424 },
  { id: "tofu", name: "Tofu, firm", group: "Protein", portion: "about half a block (100 g)", allergens: ["soy"], calories: 144, sugarG: null, sodiumMg: 14, usda: 172475 },
  { id: "mung-beans", name: "Mung beans (monggo), boiled", group: "Protein", portion: "about 1 cup (200 g)", allergens: [], calories: 210, sugarG: 4, sodiumMg: 4, usda: 174257 },
  { id: "peanuts", name: "Peanuts, dry-roasted, unsalted", group: "Protein", portion: "a small handful (28 g)", allergens: ["peanut"], calories: 164, sugarG: 1.4, sodiumMg: 2, usda: 173806 },
  { id: "peanut-butter", name: "Peanut butter, unsalted", group: "Protein", portion: "2 tablespoons (32 g)", allergens: ["peanut"], calories: 191, sugarG: 3.4, sodiumMg: 5, usda: 172470 },
  { id: "spinach", name: "Spinach, boiled", group: "Vegetables", portion: "about half a cup (90 g)", allergens: [], calories: 21, sugarG: 0.4, sodiumMg: 63, usda: 168463 },
  { id: "malunggay", name: "Malunggay leaves, boiled", group: "Vegetables", portion: "about 1 cup (60 g)", allergens: [], calories: 36, sugarG: 0.6, sodiumMg: 5, usda: 168417 },
  { id: "squash", name: "Squash (kalabasa), boiled", group: "Vegetables", portion: "about 1 cup (120 g)", allergens: [], calories: 24, sugarG: 2.5, sodiumMg: 1, usda: 168449 },
  { id: "eggplant", name: "Eggplant, boiled", group: "Vegetables", portion: "1 small (100 g)", allergens: [], calories: 35, sugarG: 3.2, sodiumMg: 1, usda: 169229 },
  { id: "carrots", name: "Carrots, boiled", group: "Vegetables", portion: "about half a cup (80 g)", allergens: [], calories: 28, sugarG: 2.8, sodiumMg: 46, usda: 170394 },
  { id: "cabbage", name: "Cabbage, boiled", group: "Vegetables", portion: "about half a cup (75 g)", allergens: [], calories: 17, sugarG: 2.1, sodiumMg: 6, usda: 169976 },
  { id: "green-beans", name: "Green beans, boiled", group: "Vegetables", portion: "about 1 cup (125 g)", allergens: [], calories: 44, sugarG: 4.5, sodiumMg: 1, usda: 169141 },
  { id: "cucumber", name: "Cucumber, raw", group: "Vegetables", portion: "about 1 cup sliced (100 g)", allergens: [], calories: 15, sugarG: 1.7, sodiumMg: 2, usda: 168409 },
  { id: "banana", name: "Banana", group: "Fruit", portion: "1 medium (118 g)", allergens: [], calories: 105, sugarG: 14.4, sodiumMg: 1, usda: 173944 },
  { id: "apple", name: "Apple", group: "Fruit", portion: "1 medium (180 g)", allergens: [], calories: 94, sugarG: 18.7, sodiumMg: 2, usda: 171688 },
  { id: "mango", name: "Mango", group: "Fruit", portion: "about 1 cup (165 g)", allergens: [], calories: 99, sugarG: 22.6, sodiumMg: 2, usda: 169910 },
  { id: "papaya", name: "Papaya", group: "Fruit", portion: "about 1 cup (145 g)", allergens: [], calories: 62, sugarG: 11.3, sodiumMg: 12, usda: 169926 },
  { id: "orange", name: "Orange", group: "Fruit", portion: "1 medium (130 g)", allergens: [], calories: 61, sugarG: 12.2, sodiumMg: 0, usda: 169097 },
  { id: "watermelon", name: "Watermelon", group: "Fruit", portion: "about 1 cup (150 g)", allergens: [], calories: 45, sugarG: 9.3, sodiumMg: 2, usda: 167765 },
  { id: "guava", name: "Guava", group: "Fruit", portion: "1 fruit (55 g)", allergens: [], calories: 37, sugarG: 4.9, sodiumMg: 1, usda: 173044 },
  { id: "low-fat-milk", name: "Low-fat milk (1%)", group: "Dairy", portion: "1 glass (244 g)", allergens: ["milk"], calories: 102, sugarG: 12.7, sodiumMg: 107, usda: 170872 },
  { id: "yogurt", name: "Plain low-fat yogurt", group: "Dairy", portion: "1 small cup (170 g)", allergens: ["milk"], calories: 107, sugarG: 12, sodiumMg: 119, usda: 170886 },
  { id: "water", name: "Water", group: "Drinks", portion: "1 glass (240 g)", allergens: [], calories: 0, sugarG: 0, sodiumMg: 7, usda: 175103 },
  { id: "tea", name: "Tea, unsweetened", group: "Drinks", portion: "1 cup (240 g)", allergens: [], calories: 2, sugarG: 0, sodiumMg: 7, usda: 173227 },
  { id: "coffee", name: "Coffee, unsweetened", group: "Drinks", portion: "1 cup (240 g)", allergens: [], calories: 2, sugarG: 0, sodiumMg: 5, usda: 171890 },
  { id: "orange-juice", name: "Orange juice, fresh", group: "Drinks", portion: "1 glass (250 g)", allergens: [], calories: 113, sugarG: 21, sodiumMg: 3, usda: 169098 },
  { id: "coconut-water", name: "Coconut water, unsweetened", group: "Drinks", portion: "1 glass (240 g)", allergens: [], calories: 43, sugarG: 9.4, sodiumMg: 62, usda: 174831 },
];
