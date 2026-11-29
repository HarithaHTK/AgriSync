# Test data for CSV bulk upload

Sample files for trying the **Import CSV** dialogs in the portal. Upload them in this order:

1. `product/products-category-test.csv` (Products page): 20 hotel / supermarket products in 4 categories
   (Vegetables, Fruits, Fish & Seafood, Dairy & Eggs). The categories are created automatically.
2. `consumption/consumption-2026-MM.csv` (Consumption page): daily consumption of those 20 products,
   1 Jun to 29 Nov 2026, one file per month (580–620 rows each, under the 1,000-row upload limit).
   Most rows give `unit_price`, every 10th gives `amount_spent`.

If you upload the consumption files first, the products are still created, but without categories.
