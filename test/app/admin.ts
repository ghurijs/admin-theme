import {
  AdminSite,
  action,
  admin,
  DateRangeFilter,
  ModelAdmin,
  MultipleChoicesFilter,
  NumericRangeFilter,
  TabularInline,
} from '@ghuri/admin'
import type { Context } from 'hono'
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
  override listDisplay = ['title', 'kind', 'seats', 'live']
  override listFilter: any = [
    ['day', DateRangeFilter],
    ['seats', NumericRangeFilter],
    ['kind', MultipleChoicesFilter],
    'live',
  ]
  actionsRow = ['goLive', 'duplicate', 'cancel']
  actionsDetail = ['goLive', 'remind', 'duplicate', 'cancel']
  actionsSubmitLine = ['saveAndLive']

  @action({ description: 'Go live', primary: true, icon: 'rocket' })
  async goLive(c: Context, id: string) {
    await Event.objects.filter({ pk: id }).update({ live: true })
    await this.messageUser(c, 'Live now.')
  }
  @action({ description: 'Send reminder', icon: 'send', confirm: 'Email everyone?' })
  async remind(_c: Context, _id: string) {}
  @action({ description: 'Duplicate', icon: 'not-an-icon' })
  async duplicate(_c: Context, _id: string) {}
  @action({ description: 'Cancel event', confirm: true })
  async cancel(_c: Context, _id: string) {}
  @action({ description: 'Save and go live' })
  async saveAndLive(_c: Context, obj: Event) {
    ;(obj as any).live = true
    await obj.save()
  }
}
admin.site.register(Event, EventAdmin)

/** A second site: the theme reads `icon`, `tabs` and `markdown` from the ModelAdmin of the site rendering the page. */
export const staffSite = new AdminSite({ name: 'staff' })
export class StaffPostAdmin extends ModelAdmin<Post> {
  icon = 'megaphone'
  tabs: any = true
  markdown = ['body']
  override inlines = [CommentInline]
  override fieldsets: any = [
    [null, { fields: ['title', 'slug', 'body'] }],
    ['Publishing', { fields: ['published', 'tags'] }],
  ]
}
staffSite.register(Post, StaffPostAdmin)
staffSite.register(Tag)
