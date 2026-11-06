# HaloDesk v0.8.7

HaloDesk applies a receptionist preset on each AI turn. The six presets cover General Services, Retail, Beauty and Makeup, Food and Beverage, Repair, and Clinic Reception. Existing category names such as `Makeup Artist` and `Fitness Apparel` map to a preset. Owner preferences and approved facts travel as context. Shared instructions keep the customer's language and the readable chat format from v0.8.6.

## Install and try

1. Copy the contents of this folder into the HaloDesk project root and keep the existing environment configuration. The release uses the existing database schema.
2. Run `npm ci`, `npm test`, and `npm run build`. Use a test branch and a Netlify Deploy Preview for acceptance testing.
3. In **Paste your website**, review the suggested **Receptionist category** with the extracted details. The category chosen there applies to the private preview.
4. For customer chat, go to **Owner Settings**, choose or type the business **Category**, and select **Save AI receptionist settings**. This saves the category and preferences independently of business hours. Publish reviewed business facts through the existing Business Brain flow.

## Verify the behavior

| Scenario | What to check |
| --- | --- |
| Makeup website | The review suggests Beauty and Makeup for a clearly identified makeup service. The preview preserves the starting price and travel fee conditions. |
| Retail follow-up | The assistant recalls the products, presents verified options and keeps exact variant stock separate. |
| Live category change | A saved category changes the preset on the next turn. Saving preview knowledge preserves the live category. |
| Appointment | The model can request a booking review for an active service. The server creates a booking after signed customer confirmation. |
| Clinic reception | Routine hours and fee questions receive a grounded answer. When the model flags a clinical or urgent concern, the server uses the referral reply before exposing appointment tools. |

The clinic routing decision comes from the model. The server referral text supports English and Filipino. An administrative action may require one extra model call. Review the escalation wording and real conversations with the clinic before using the preset with patients. The automated tests use simulated routing decisions.

## Compare the prompts

On a configured test machine, run the following command to compare v0.8.6 preview instructions and the new preset with the same model, questions and source facts.

```sh
node --env-file=.env.local --import tsx scripts/evaluate-conversations.ts --live --compare --limit=22
```

The full comparison can make 44 model requests. Review `evaluation/results/latest.json` for each case's rubric, replies, response time and token usage. Score factuality, completeness, language, naturalness and action handling. The script leaves those scores for human review.
