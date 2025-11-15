'use client';

import { api } from '@convex/_generated/api';
import { useNavigate } from '@tanstack/react-router';
import { useForm } from '@tanstack/react-form';
import { useAction } from 'convex/react';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { Textarea } from '~/components/ui/textarea';
import { getErrorMessage } from '~/lib/error-utils';

interface Ingredient {
  id: string;
  name: string;
  amount?: string;
  unit?: string;
  order: number;
}

interface Step {
  id: string;
  content: string;
  order: number;
}

interface Note {
  id: string;
  content: string;
  order: number;
}

interface CreateRecipeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateRecipeDialog({
  open,
  onOpenChange,
}: CreateRecipeDialogProps) {
  const navigate = useNavigate();
  const createRecipe = useAction(api.recipes.createRecipe);

  const form = useForm({
    defaultValues: {
      title: '',
      description: '',
      visibility: 'private' as 'private' | 'shared' | 'public',
      ingredients: [] as Array<Ingredient>,
      steps: [] as Array<Step>,
      notes: [] as Array<Note>,
      servings: undefined as number | undefined,
      prepTime: undefined as number | undefined,
      cookTime: undefined as number | undefined,
      tags: [] as Array<string>,
      tagInput: '',
      cuisine: '',
      difficulty: '',
    },
    onSubmit: async ({ value }) => {
      if (!value.title.trim()) {
        return;
      }

      // Filter out empty ingredients and steps
      const validIngredients = value.ingredients
        .filter((ing) => ing.name.trim())
        .map((ing, idx) => ({
          ...ing,
          order: (idx + 1) * 100,
          amount: ing.amount?.trim() || undefined,
          unit: ing.unit?.trim() || undefined,
        }));

      const validSteps = value.steps
        .filter((step) => step.content.trim())
        .map((step, idx) => ({
          ...step,
          order: (idx + 1) * 100,
        }));

      const validNotes = value.notes
        .filter((note) => note.content.trim())
        .map((note, idx) => ({
          ...note,
          order: (idx + 1) * 100,
        }));

      try {
        const result = await createRecipe({
          title: value.title.trim(),
          description: value.description.trim() || undefined,
          visibility: value.visibility,
          ingredients: validIngredients,
          steps: validSteps,
          notes: validNotes.length > 0 ? validNotes : undefined,
          metadata: {
            servings: value.servings,
            prepTime: value.prepTime,
            cookTime: value.cookTime,
            tags: value.tags.length > 0 ? value.tags : undefined,
            cuisine: value.cuisine.trim() || undefined,
            difficulty: value.difficulty.trim() || undefined,
          },
        });
        onOpenChange(false);
        form.reset();
        navigate({ to: `/recipes/${result.recipeId}` });
      } catch (error) {
        console.error('Failed to create recipe:', error);
        toast.error('Failed to create recipe', {
          description: getErrorMessage(
            error instanceof Error ? error : new Error(String(error)),
          ),
        });
      }
    },
  });

  const handleAddIngredient = () => {
    const currentIngredients = form.getFieldValue('ingredients');
    const newIngredient: Ingredient = {
      id: `ing-${Date.now()}-${Math.random()}`,
      name: '',
      amount: '',
      unit: '',
      order: (currentIngredients.length + 1) * 100,
    };
    form.setFieldValue('ingredients', (prev) => [...prev, newIngredient]);
  };

  const handleMoveIngredient = (index: number, direction: 'up' | 'down') => {
    form.setFieldValue('ingredients', (ingredients) => {
      if (
        (direction === 'up' && index === 0) ||
        (direction === 'down' && index === ingredients.length - 1)
      ) {
        return ingredients;
      }
      const newIndex = direction === 'up' ? index - 1 : index + 1;
      // Create a new array with items in the new order
      const newIngredients = [...ingredients];
      const [movedItem] = newIngredients.splice(index, 1);
      newIngredients.splice(newIndex, 0, movedItem);
      return newIngredients;
    });
  };

  const handleAddStep = () => {
    const currentSteps = form.getFieldValue('steps');
    const newStep: Step = {
      id: `step-${Date.now()}-${Math.random()}`,
      content: '',
      order: (currentSteps.length + 1) * 100,
    };
    form.setFieldValue('steps', (prev) => [...prev, newStep]);
  };

  const handleMoveStep = (index: number, direction: 'up' | 'down') => {
    form.setFieldValue('steps', (steps) => {
      if (
        (direction === 'up' && index === 0) ||
        (direction === 'down' && index === steps.length - 1)
      ) {
        return steps;
      }
      const newIndex = direction === 'up' ? index - 1 : index + 1;
      // Create a new array with items in the new order
      const newSteps = [...steps];
      const [movedItem] = newSteps.splice(index, 1);
      newSteps.splice(newIndex, 0, movedItem);
      return newSteps;
    });
  };

  const handleAddNote = () => {
    const currentNotes = form.getFieldValue('notes');
    const newNote: Note = {
      id: `note-${Date.now()}-${Math.random()}`,
      content: '',
      order: (currentNotes.length + 1) * 100,
    };
    form.setFieldValue('notes', (prev) => [...prev, newNote]);
  };

  const handleAddTag = () => {
    const tagInput = form.getFieldValue('tagInput');
    const tags = form.getFieldValue('tags');
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      form.setFieldValue('tags', [...tags, tagInput.trim()]);
      form.setFieldValue('tagInput', '');
    }
  };

  const handleRemoveTag = (tag: string) => {
    const tags = form.getFieldValue('tags');
    form.setFieldValue(
      'tags',
      tags.filter((t) => t !== tag),
    );
  };

  const handleClose = () => {
    if (!form.state.isSubmitting) {
      onOpenChange(false);
      form.reset();
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Recipe</DialogTitle>
          <DialogDescription>
            Fill in the details to create a new recipe. All fields are optional
            except the title.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
          className="space-y-6 py-4"
        >
          {/* Basic Info */}
          <div className="space-y-4">
            <form.Field
              name="title"
              validators={{
                onChange: ({ value }) =>
                  !value.trim() ? 'Title is required' : undefined,
              }}
            >
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>
                    Title <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    placeholder="Recipe title"
                  />
                  {field.state.meta.errors.length > 0 && (
                    <p className="text-sm text-destructive">
                      {field.state.meta.errors[0]}
                    </p>
                  )}
                </div>
              )}
            </form.Field>

            <form.Field name="description">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Description</Label>
                  <Textarea
                    id={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    placeholder="Brief description of the recipe"
                    rows={2}
                  />
                </div>
              )}
            </form.Field>

            <form.Field name="visibility">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Visibility</Label>
                  <Select
                    value={field.state.value}
                    onValueChange={(value) =>
                      field.handleChange(
                        value as 'private' | 'shared' | 'public',
                      )
                    }
                  >
                    <SelectTrigger id={field.name}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="private">Private</SelectItem>
                      <SelectItem value="shared">Shared</SelectItem>
                      <SelectItem value="public">Public</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </form.Field>
          </div>

          {/* Ingredients */}
          <form.Subscribe
            selector={(state) => state.values.ingredients}
            children={(ingredients) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Ingredients</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddIngredient}
                  >
                    <PlusIcon className="h-4 w-4 mr-1" />
                    Add Ingredient
                  </Button>
                </div>
                <div className="space-y-2">
                  {ingredients.map((ingredient, index) => (
                    <div
                      key={`${ingredient.id}-${index}`}
                      className="flex gap-2 items-start p-2 border rounded-md"
                    >
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleMoveIngredient(index, 'up')}
                          disabled={index === 0}
                        >
                          <ArrowUpIcon className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleMoveIngredient(index, 'down')}
                          disabled={index === ingredients.length - 1}
                        >
                          <ArrowDownIcon className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="flex-1 flex gap-2">
                        <form.Field name={`ingredients.${index}.amount` as any}>
                          {(amountField: any) => (
                            <Input
                              placeholder="Amount"
                              value={(amountField.state.value as string) || ''}
                              onChange={(e) =>
                                amountField.handleChange(e.target.value)
                              }
                              onBlur={amountField.handleBlur}
                              className="w-20"
                            />
                          )}
                        </form.Field>
                        <form.Field name={`ingredients.${index}.unit` as any}>
                          {(unitField: any) => (
                            <Input
                              placeholder="Unit"
                              value={(unitField.state.value as string) || ''}
                              onChange={(e) =>
                                unitField.handleChange(e.target.value)
                              }
                              onBlur={unitField.handleBlur}
                              className="w-28"
                            />
                          )}
                        </form.Field>
                        <div className="flex gap-2 flex-1">
                          <form.Field name={`ingredients.${index}.name` as any}>
                            {(nameField: any) => (
                              <Input
                                placeholder="Name"
                                value={(nameField.state.value as string) || ''}
                                onChange={(e) =>
                                  nameField.handleChange(e.target.value)
                                }
                                onBlur={nameField.handleBlur}
                                className="flex-1"
                              />
                            )}
                          </form.Field>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              form.setFieldValue('ingredients', (prev) =>
                                prev.filter((_, i) => i !== index),
                              );
                            }}
                          >
                            <TrashIcon className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          />

          {/* Steps */}
          <form.Subscribe
            selector={(state) => state.values.steps}
            children={(steps) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Instructions</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddStep}
                  >
                    <PlusIcon className="h-4 w-4 mr-1" />
                    Add Step
                  </Button>
                </div>
                <div className="space-y-2">
                  {steps.map((step, index) => (
                    <div
                      key={`${step.id}-${index}`}
                      className="flex gap-2 items-start p-2 border rounded-md"
                    >
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleMoveStep(index, 'up')}
                          disabled={index === 0}
                        >
                          <ArrowUpIcon className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleMoveStep(index, 'down')}
                          disabled={index === steps.length - 1}
                        >
                          <ArrowDownIcon className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="flex-1 flex gap-2">
                        <form.Field name={`steps.${index}.content` as any}>
                          {(contentField: any) => (
                            <Textarea
                              placeholder={`Step ${index + 1}`}
                              value={(contentField.state.value as string) || ''}
                              onChange={(e) =>
                                contentField.handleChange(e.target.value)
                              }
                              onBlur={contentField.handleBlur}
                              rows={2}
                            />
                          )}
                        </form.Field>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            form.setFieldValue('steps', (prev) =>
                              prev.filter((_, i) => i !== index),
                            );
                          }}
                        >
                          <TrashIcon className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          />

          {/* Notes */}
          <form.Subscribe
            selector={(state) => state.values.notes}
            children={(notes) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Notes (Optional)</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddNote}
                  >
                    <PlusIcon className="h-4 w-4 mr-1" />
                    Add Note
                  </Button>
                </div>
                <div className="space-y-2">
                  {notes.map((note, index) => (
                    <div
                      key={`${note.id}-${index}`}
                      className="flex gap-2 items-start p-2 border rounded-md"
                    >
                      <form.Field name={`notes.${index}.content` as any}>
                        {(contentField: any) => (
                          <Textarea
                            placeholder="Note"
                            value={(contentField.state.value as string) || ''}
                            onChange={(e) =>
                              contentField.handleChange(e.target.value)
                            }
                            onBlur={contentField.handleBlur}
                            rows={2}
                            className="flex-1"
                          />
                        )}
                      </form.Field>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          form.setFieldValue('notes', (prev) =>
                            prev.filter((_, i) => i !== index),
                          );
                        }}
                      >
                        <TrashIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          />

          {/* Metadata */}
          <div className="space-y-4">
            <Label>Recipe Details</Label>
            <div className="grid grid-cols-3 gap-4">
              <form.Field name="servings">
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor={field.name}>Servings</Label>
                    <Input
                      id={field.name}
                      type="number"
                      min="1"
                      value={field.state.value ?? ''}
                      onChange={(e) =>
                        field.handleChange(
                          e.target.value === ''
                            ? undefined
                            : parseInt(e.target.value, 10),
                        )
                      }
                      onBlur={field.handleBlur}
                      placeholder="4"
                    />
                  </div>
                )}
              </form.Field>
              <form.Field name="prepTime">
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor={field.name}>Prep Time (min)</Label>
                    <Input
                      id={field.name}
                      type="number"
                      min="0"
                      value={field.state.value ?? ''}
                      onChange={(e) =>
                        field.handleChange(
                          e.target.value === ''
                            ? undefined
                            : parseInt(e.target.value, 10),
                        )
                      }
                      onBlur={field.handleBlur}
                      placeholder="15"
                    />
                  </div>
                )}
              </form.Field>
              <form.Field name="cookTime">
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor={field.name}>Cook Time (min)</Label>
                    <Input
                      id={field.name}
                      type="number"
                      min="0"
                      value={field.state.value ?? ''}
                      onChange={(e) =>
                        field.handleChange(
                          e.target.value === ''
                            ? undefined
                            : parseInt(e.target.value, 10),
                        )
                      }
                      onBlur={field.handleBlur}
                      placeholder="30"
                    />
                  </div>
                )}
              </form.Field>
            </div>

            <form.Field name="cuisine">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Cuisine</Label>
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    placeholder="e.g., Italian, Mexican"
                  />
                </div>
              )}
            </form.Field>

            <form.Field name="difficulty">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Difficulty</Label>
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    placeholder="e.g., Easy, Medium, Hard"
                  />
                </div>
              )}
            </form.Field>

            <div className="space-y-2">
              <Label htmlFor="tagInput">Tags</Label>
              <form.Field name="tagInput">
                {(field) => (
                  <div className="flex gap-2">
                    <Input
                      id={field.name}
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      onBlur={field.handleBlur}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="Add a tag and press Enter"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleAddTag}
                    >
                      <PlusIcon className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </form.Field>
              <form.Field name="tags">
                {(field) => (
                  <>
                    {field.state.value.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {field.state.value.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-muted rounded-md text-sm"
                          >
                            {tag}
                            <button
                              type="button"
                              onClick={() => handleRemoveTag(tag)}
                              className="hover:text-destructive"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </form.Field>
            </div>
          </div>
        </form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={form.state.isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            onClick={(e) => {
              e.preventDefault();
              form.handleSubmit();
            }}
            disabled={
              !form.state.values.title.trim() || form.state.isSubmitting
            }
          >
            {form.state.isSubmitting ? 'Creating...' : 'Create Recipe'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
