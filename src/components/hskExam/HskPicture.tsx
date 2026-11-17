import React from 'react';
import {
  Apple, Armchair, Baby, BedDouble, Bike, Book, BookOpen, Bus, Cake, Car, CarTaxiFront, Cat, CloudRain,
  Coffee, CupSoda, Dog, DoorOpen, Egg, Eye, Fish, Flower2, Footprints, Gift, GlassWater, Hospital, House,
  Laptop, Milk, Music, Newspaper, Phone, PhoneCall, Plane, School, Shirt, ShoppingBag, Snowflake, Store,
  Sun, Ticket, TrainFront, Tv, Utensils, Watch, type LucideIcon,
} from 'lucide-react';
import { PICTURE_LABELS } from './hskPictureKeys';

const ICONS: Record<string, LucideIcon> = {
  plane: Plane, cat: Cat, dog: Dog, read: BookOpen, book: Book, sun: Sun, rain: CloudRain, snow: Snowflake,
  apple: Apple, tea: Coffee, cup: CupSoda, water: GlassWater, milk: Milk, school: School, hospital: Hospital,
  store: Store, bus: Bus, bike: Bike, car: Car, taxi: CarTaxiFront, train: TrainFront, sleep: BedDouble,
  eat: Utensils, call: PhoneCall, phone: Phone, shopping: ShoppingBag, tv: Tv, cake: Cake, chair: Armchair,
  clothes: Shirt, home: House, fish: Fish, run: Footprints, gift: Gift, watch: Watch, flower: Flower2, eye: Eye,
  ticket: Ticket, egg: Egg, newspaper: Newspaper, music: Music, door: DoorOpen, computer: Laptop, baby: Baby,
};

/** Hình minh họa cho câu HSK: icon nét đơn trên ô nền nhạt, có nhãn cho trình đọc màn hình. */
export function HskPicture({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = ICONS[name];
  const box = size === 'lg' ? 'h-28 w-28' : size === 'sm' ? 'h-14 w-14' : 'h-20 w-20';
  const icon = size === 'lg' ? 'h-14 w-14' : size === 'sm' ? 'h-7 w-7' : 'h-10 w-10';
  return (
    <span
      role="img"
      aria-label={`Hình: ${PICTURE_LABELS[name] || name}`}
      className={`inline-grid ${box} shrink-0 place-items-center rounded-2xl border border-border bg-surface-2 text-ink`}
    >
      {Icon ? <Icon className={icon} strokeWidth={1.6} aria-hidden="true" /> : <span className="text-xs">{name}</span>}
    </span>
  );
}
