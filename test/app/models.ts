import {
  BooleanField,
  CASCADE,
  CharField,
  DateField,
  DateTimeField,
  ForeignKey,
  IntegerField,
  JSONField,
  type Manager,
  ManyToManyField,
  Model,
  SlugField,
  TextField,
  TimeField,
} from '@ghuri/orm'
import { FileExtensionValidator, FileField, ImageField } from '@ghuri/storage'

export class Tag extends Model({ name: new CharField({ maxLength: 50 }) }) {
  declare static objects: Manager<Tag>
  override toString() {
    return this.name
  }
}

export class Post extends Model({
  title: new CharField({ maxLength: 200 }),
  slug: new SlugField({ unique: true }),
  body: new TextField({ blank: true }),
  published: new BooleanField({ default: false }),
  tags: new ManyToManyField(() => Tag, { blank: true }),
  createdAt: new DateTimeField({ default: () => new Date() }),
}) {
  static Meta = { ordering: ['-createdAt'] }
  declare static objects: Manager<Post>
  override toString() {
    return this.title
  }
}

export class Comment extends Model({
  post: new ForeignKey(() => Post, { onDelete: CASCADE, relatedName: 'comments' }),
  author: new CharField({ maxLength: 100 }),
  text: new TextField(),
  approved: new BooleanField({ default: false }),
}) {
  declare static objects: Manager<Comment>
  override toString() {
    return `Comment by ${this.author}`
  }
}

/** Every widget the theme enhances: date, time, date-time, JSON, image, file and a Markdown text. */
export class Event extends Model({
  title: new CharField({ maxLength: 100 }),
  day: new DateField({ null: true, blank: true }),
  opensAt: new TimeField({ null: true, blank: true }),
  startsAt: new DateTimeField({ null: true, blank: true }),
  data: new JSONField({ null: true, blank: true }),
  poster: new ImageField({ uploadTo: 'posters/', blank: true }),
  handout: new FileField({ uploadTo: 'handouts/', blank: true, accept: '.pdf,image/*' }),
  slides: new FileField({
    uploadTo: 'slides/',
    blank: true,
    validators: [new FileExtensionValidator(['pdf', 'key', 'pptx'])],
  }),
  notes: new TextField({ blank: true }),
  summary: new TextField({ blank: true }),
  seats: new IntegerField({ default: 0 }),
  kind: new CharField({
    maxLength: 10,
    default: 'talk',
    choices: [
      ['talk', 'Talk'],
      ['workshop', 'Workshop'],
      ['meetup', 'Meetup'],
    ],
  }),
  live: new BooleanField({ default: false }),
}) {
  declare static objects: Manager<Event>
  override toString() {
    return this.title
  }
}
