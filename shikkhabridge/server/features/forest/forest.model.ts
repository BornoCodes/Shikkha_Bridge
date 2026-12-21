import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from "typeorm";

@Entity()
export class StudyForest {
  @PrimaryColumn({ length: 36 }) student!: string;
  @Column({ length: 80 }) timezone!: string;
}

@Entity()
@Index(["student", "day"])
export class ForestReward {
  @PrimaryColumn({ length: 36 }) student!: string;
  @PrimaryColumn({ length: 32 }) key!: string;
  @Column("date") day!: string;
  @Column({ length: 60 }) reason!: string;
  @Column("int") seeds!: number;
  @Column("int") growth!: number;
}

@Entity()
@Index(["student", "request"], { unique: true })
@Index(["student", "plot"], { unique: true })
export class ForestTree {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) student!: string;
  @Column({ length: 60 }) request!: string;
  @Column({ length: 20 }) species!: string;
  @Column("int") plot!: number;
  @Column("int") spent!: number;
  @Column("int") growthAtPlanting!: number;
  @CreateDateColumn() plantedAt!: Date;
}

export const forestEntities = [StudyForest, ForestReward, ForestTree];

export const stages = [
  "Seed",
  "Germination",
  "Young Sprout",
  "Sapling",
  "Young Tree",
  "Developing Tree",
  "Mature Tree",
  "Flourishing Tree",
];
export const forestRules = {
  daily: { seeds: 1, growth: 1 },
  dailyGoal: { activities: 2, seeds: 1, growth: 1 },
  weeklyGoal: { days: 5, seeds: 3, growth: 3 },
  milestones: [
    { days: 7, seeds: 3, growth: 5 },
    { days: 30, seeds: 10, growth: 5 },
    { days: 60, seeds: 15, growth: 5 },
    { days: 100, seeds: 25, growth: 5 },
  ],
};
export const species = [
  {
    id: "neem",
    name: "Neem",
    seeds: 3,
    unlock: 0,
    category: "Starter",
    description: "A leafy, spreading tree that grows quickly at first.",
    thresholds: [0, 1, 3, 10, 25, 50, 85, 115],
  },
  {
    id: "mango",
    name: "Mango",
    seeds: 5,
    unlock: 0,
    category: "Starter",
    description:
      "A broad canopy that fills out steadily and bears golden fruit.",
    thresholds: [0, 1, 5, 15, 30, 60, 100, 130],
  },
  {
    id: "coconut",
    name: "Coconut",
    seeds: 5,
    unlock: 0,
    category: "Starter",
    description: "A slender palm with long fronds and a tall silhouette.",
    thresholds: [0, 1, 5, 12, 25, 50, 90, 120],
  },
  {
    id: "kadam",
    name: "Kadam",
    seeds: 7,
    unlock: 3,
    category: "Woodland",
    description: "A rounded canopy decorated with golden flower balls.",
    thresholds: [0, 1, 5, 15, 32, 60, 100, 130],
  },
  {
    id: "krishnachura",
    name: "Krishnachura",
    seeds: 10,
    unlock: 7,
    category: "Flowering",
    description: "A low, spreading canopy that develops deep red flowers.",
    thresholds: [0, 1, 5, 15, 30, 65, 105, 140],
  },
  {
    id: "palash",
    name: "Palash",
    seeds: 10,
    unlock: 7,
    category: "Flowering",
    description: "An upright tree with clusters of bright orange flowers.",
    thresholds: [0, 1, 5, 15, 32, 65, 105, 140],
  },
  {
    id: "banyan",
    name: "Banyan",
    seeds: 15,
    unlock: 14,
    category: "Heritage",
    description: "A slow-growing tree with a wide canopy and aerial roots.",
    thresholds: [0, 1, 6, 18, 36, 70, 110, 155],
  },
];
