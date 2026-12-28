import {
  Bell,
  Calculator,
  Camera,
  Calendar,
  CheckSquare,
  Clock,
  CloudSun,
  Globe,
  HardDrive,
  Instagram,
  Link2,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Music,
  Phone,
  Play,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  StickyNote,
  Users,
  Video,
  Share2,
  AtSign,
} from "lucide-react";

interface AppIconProps {
  appId: string;
  size?: number;
  className?: string;
}

export function AppIcon({ appId, size = 18, className = "" }: AppIconProps) {
  const props = { size, className };
  switch (appId.toLowerCase()) {
    case "notes":
      return <StickyNote {...props} />;
    case "tasks":
      return <CheckSquare {...props} />;
    case "calendar":
      return <Calendar {...props} />;
    case "calculator":
      return <Calculator {...props} />;
    case "clock":
      return <Clock {...props} />;
    case "weather":
      return <CloudSun {...props} />;
    case "contacts":
      return <Users {...props} />;
    case "compose":
      return <Send {...props} />;
    case "youtube":
      return <Play {...props} />;
    case "whatsapp":
      return <MessageCircle {...props} />;
    case "facebook":
      return <Share2 {...props} />;
    case "messenger":
      return <MessageSquare {...props} />;
    case "gmail":
      return <Mail {...props} />;
    case "maps":
      return <MapPin {...props} />;
    case "spotify":
      return <Music {...props} />;
    case "telegram":
      return <Send {...props} />;
    case "instagram":
      return <Instagram {...props} />;
    case "drive":
      return <HardDrive {...props} />;
    case "phone":
      return <Phone {...props} />;
    case "sms":
      return <Bell {...props} />;
    case "chrome":
      return <Globe {...props} />;
    case "playstore":
      return <ShoppingBag {...props} />;
    case "x":
      return <AtSign {...props} />;
    case "linkedin":
      return <Linkedin {...props} />;
    case "zoom":
      return <Video {...props} />;
    case "camera":
      return <Camera {...props} />;
    case "settings":
      return <Settings {...props} />;
    case "permissions":
      return <ShieldCheck {...props} />;
    default:
      return <Link2 {...props} />;
  }
}
