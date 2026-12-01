import {
  BooleanField,
  CASCADE,
  CharField,
  DateTimeField,
  ForeignKey,
  type Manager,
  ManyToManyField,
  Model,
  SlugField,
  TextField,
} from '@ghuri/orm'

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
