import { admin, ModelAdmin, TabularInline } from '@ghuri/admin'
import { Comment, Event, Post, Tag } from './models'
import { Brand, Category, Collection, Gadget, Offer, Order, Product, Review, Warehouse } from './shop'

export class CommentInline extends TabularInline<Comment> {
  model = Comment
  extra = 1
}

export class PostAdmin extends ModelAdmin<Post> {
  override listDisplay = ['title', 'published', 'createdAt']
  override listFilter = ['published']
  override searchFields = ['title', 'body']
  override prepopulatedFields = { slug: ['title'] }
  override filterHorizontal = ['tags']
  override dateHierarchy = 'createdAt'
  override inlines = [CommentInline]
  override fieldsets: any = [
    [null, { fields: ['title', 'slug', 'body'] }],
    ['Publishing', { fields: ['published', 'tags'] }],
  ]
  /** Read by @ghuri/admin-theme. */
  icon = 'newspaper'
  tabs: any = null
}

export class CommentAdmin extends ModelAdmin<Comment> {
  override listDisplay = ['author', 'post', 'approved']
  override listEditable = ['approved']
}

admin.site.register(Post, PostAdmin)
admin.site.register(Comment, CommentAdmin)
admin.site.register(Tag)
admin.site.register([Brand, Category, Collection, Offer, Order, Product, Review, Warehouse, Gadget])

export class EventAdmin extends ModelAdmin<Event> {
  /** Read by @ghuri/admin-theme: edit `notes` as Markdown. */
  markdown = ['notes']
}
admin.site.register(Event, EventAdmin)
