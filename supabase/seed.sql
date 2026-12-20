INSERT INTO public.pet_items (id, name, emoji, cost)
VALUES
    ('fc7298e8-36bc-459e-9a6d-15f05309cc9f', 'Blue Bow', '🎀', 650),
    ('5c5ddeea-b997-4519-bba7-0c6f53e71647', 'Brown Bow', '🎀', 600),
    ('22cf5fad-d781-45ba-953d-4e7e45912d1f', 'Green Bow', '🎀', 500),
    ('e66eff04-ea3f-4a3f-894f-22d0be9ed824', 'Orange Bow', '🎀', 350),
    ('5e19deab-92d2-431c-b32c-009a81673b63', 'Pink Bow', '🎀', 400),
    ('a901e17b-4e09-4974-ba9a-5d16840bb6ba', 'Red Bow', '🎀', 450)
ON CONFLICT (id) DO NOTHING;