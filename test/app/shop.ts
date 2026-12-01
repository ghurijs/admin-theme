// A second app with many models: the sidebar renders it as a collapsible tree.
import { AppConfig } from '@ghuri/core'
import { CharField, type Manager, Model } from '@ghuri/orm'

const named = () => ({ name: new CharField({ maxLength: 50 }) })

export class Brand extends Model(named()) {
  declare static objects: Manager<Brand>
}
export class Category extends Model(named()) {
  static Meta = { verboseNamePlural: 'categories' }
  declare static objects: Manager<Category>
}
export class Collection extends Model(named()) {
  declare static objects: Manager<Collection>
}
export class Offer extends Model(named()) {
  declare static objects: Manager<Offer>
}
export class Order extends Model(named()) {
  declare static objects: Manager<Order>
}
export class Product extends Model(named()) {
  declare static objects: Manager<Product>
}
export class Review extends Model(named()) {
  declare static objects: Manager<Review>
}
export class Warehouse extends Model(named()) {
  declare static objects: Manager<Warehouse>
}
export class Gadget extends Model(named()) {
  declare static objects: Manager<Gadget>
}

export class ShopConfig extends AppConfig {
  name = 'shop'
  override verboseName = 'Shop'
  override models = { Brand, Category, Collection, Offer, Order, Product, Review, Warehouse, Gadget }
  /** App icon read by the theme. */
  icon = 'store'
}
