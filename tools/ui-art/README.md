# Pictures of the interface

Everything in `public/ui` is made here with Blender (the `bpy` module and Cycles): the goods, the frames, the ring of the small map and the big map on its table. Nothing here is part of the game's build.

Needs Python with `bpy`, `numpy` and `Pillow`, and these free (CC0) files from [Poly Haven](https://polyhaven.com):

- models, glTF at 1k, one folder each, in `$PH` (/tmp/ph): Lantern_01, alarm_clock_01, bananas, binder_notebook, book_encyclopedia_set_01, brass_candleholders, brass_diya_lantern, brass_pot_01, cardboard_box_01, carrot_cake, carved_wooden_elephant, cassette_player, cement_bag, classic_laptop, cleaner_tin_01, compost_bags, croissant, cross_pein_hammer, digital_wrist_watch, fishermans_hat, food_avocado_01, food_lime_01, hatchet, lightbulb_01, machete, magnifying_glass_01, medical_box, office_notepads, oil_tin, old_bed_frame, old_tyre, plastic_bottle_gallon, portable_cassette_player, postcard_set_01, potted_plant_01, round_spectacles, rusted_spade_01, seadogs_compass, small_plastic_torch, standing_picture_frame_01, strawberry_chocolate_cake, tea_set_01, tire_pump, vintage_flashlight, vintage_oil_lamp, vintage_pocket_watch, vintage_radio_transceiver, wall_clock, wicker_basket_01, wicker_basket_02, wooden_bowl_01, wooden_bowl_02, wooden_bucket_02, wooden_hammer_01, wooden_lantern_01, wooden_table_02, yellow_onion
- textures at 2k in `$PT` (/tmp/pt): brown_leather, brown_planks_05, dark_wood, denim_fabric, fabric_pattern_05, fine_grained_wood, lacquered_cherry_wood, leather_red_02, oak_wood_planks, rosewood_veneer1, rosewood_veneer_02, rough_wood, wood_table_001, wood_table_worn
- a studio HDRI as `$HDR` (/tmp/hdr/studio.hdr)

```sh
python items.py ITEMS              # every item; add ids for only some
python frames.py FRAMES
# map.json: see the first line of mapdata.ts
PAINT=1 python map.py map.json OUT.png 2560 48    # about 10 minutes; 1100 8 for a try
python pack.py ITEMS FRAMES OUT.png ../../public/ui
cp OUT.json ../../src/trip/atlas.json
```

`OUT.json`, which `map.py` writes beside the picture, is the matrix from the world to the picture. The game needs it as `src/trip/atlas.json`, or the pins stand in the wrong place.
