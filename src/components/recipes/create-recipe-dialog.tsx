'use client';

import { api } from '@convex/_generated/api';
import { useNavigate } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from 'lucide-react';
import { useState } from 'react';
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
  const createRecipe = useMutation(api.recipes.createRecipe);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared' | 'public'>(
    'private',
  );
  const [ingredients, setIngredients] = useState<Array<Ingredient>>([]);
  const [steps, setSteps] = useState<Array<Step>>([]);
  const [notes, setNotes] = useState<Array<Note>>([]);
  const [servings, setServings] = useState<number | undefined>();
  const [prepTime, setPrepTime] = useState<number | undefined>();
  const [cookTime, setCookTime] = useState<number | undefined>();
  const [tags, setTags] = useState<Array<string>>([]);
  const [tagInput, setTagInput] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAddIngredient = () => {
    const newIngredient: Ingredient = {
      id: `ing-${Date.now()}-${Math.random()}`,
      name: '',
      amount: '',
      unit: '',
      order: (ingredients.length + 1) * 100,
    };
    setIngredients([...ingredients, newIngredient]);
  };

  const handleUpdateIngredient = (
    id: string,
    field: 'name' | 'amount' | 'unit',
    value: string,
  ) => {
    setIngredients(
      ingredients.map((ing) =>
        ing.id === id ? { ...ing, [field]: value } : ing,
      ),
    );
  };

  const handleRemoveIngredient = (id: string) => {
    setIngredients(ingredients.filter((ing) => ing.id !== id));
  };

  const handleMoveIngredient = (id: string, direction: 'up' | 'down') => {
    const index = ingredients.findIndex((ing) => ing.id === id);
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === ingredients.length - 1)
    ) {
      return;
    }
    const newIngredients = [...ingredients];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    [newIngredients[index], newIngredients[newIndex]] = [
      newIngredients[newIndex],
      newIngredients[index],
    ];
    // Recalculate orders
    newIngredients.forEach((ing, idx) => {
      ing.order = (idx + 1) * 100;
    });
    setIngredients(newIngredients);
  };

  const handleAddStep = () => {
    const newStep: Step = {
      id: `step-${Date.now()}-${Math.random()}`,
      content: '',
      order: (steps.length + 1) * 100,
    };
    setSteps([...steps, newStep]);
  };

  const handleUpdateStep = (id: string, content: string) => {
    setSteps(
      steps.map((step) => (step.id === id ? { ...step, content } : step)),
    );
  };

  const handleRemoveStep = (id: string) => {
    setSteps(steps.filter((step) => step.id !== id));
  };

  const handleMoveStep = (id: string, direction: 'up' | 'down') => {
    const index = steps.findIndex((step) => step.id === id);
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === steps.length - 1)
    ) {
      return;
    }
    const newSteps = [...steps];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    [newSteps[index], newSteps[newIndex]] = [
      newSteps[newIndex],
      newSteps[index],
    ];
    // Recalculate orders
    newSteps.forEach((step, idx) => {
      step.order = (idx + 1) * 100;
    });
    setSteps(newSteps);
  };

  const handleAddNote = () => {
    const newNote: Note = {
      id: `note-${Date.now()}-${Math.random()}`,
      content: '',
      order: (notes.length + 1) * 100,
    };
    setNotes([...notes, newNote]);
  };

  const handleUpdateNote = (id: string, content: string) => {
    setNotes(
      notes.map((note) => (note.id === id ? { ...note, content } : note)),
    );
  };

  const handleRemoveNote = (id: string) => {
    setNotes(notes.filter((note) => note.id !== id));
  };

  const handleAddTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags([...tags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      return;
    }

    // Filter out empty ingredients and steps
    const validIngredients = ingredients
      .filter((ing) => ing.name.trim())
      .map((ing, idx) => ({
        ...ing,
        order: (idx + 1) * 100,
        amount: ing.amount?.trim() || undefined,
        unit: ing.unit?.trim() || undefined,
      }));

    const validSteps = steps
      .filter((step) => step.content.trim())
      .map((step, idx) => ({
        ...step,
        order: (idx + 1) * 100,
      }));

    const validNotes = notes
      .filter((note) => note.content.trim())
      .map((note, idx) => ({
        ...note,
        order: (idx + 1) * 100,
      }));

    setIsSubmitting(true);
    try {
      const result = await createRecipe({
        title: title.trim(),
        description: description.trim() || undefined,
        visibility,
        ingredients: validIngredients,
        steps: validSteps,
        notes: validNotes.length > 0 ? validNotes : undefined,
        metadata: {
          servings: servings,
          prepTime: prepTime,
          cookTime: cookTime,
          tags: tags.length > 0 ? tags : undefined,
          cuisine: cuisine.trim() || undefined,
          difficulty: difficulty.trim() || undefined,
        },
      });
      onOpenChange(false);
      navigate({ to: `/recipes/${result.recipeId}` });
    } catch (error) {
      console.error('Failed to create recipe:', error);
      toast.error('Failed to create recipe', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      onOpenChange(false);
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

        <div className="space-y-6 py-4">
          {/* Basic Info */}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">
                Title <span className="text-destructive">*</span>
              </Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Recipe title"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief description of the recipe"
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="visibility">Visibility</Label>
              <Select
                value={visibility}
                onValueChange={(value) =>
                  setVisibility(value as 'private' | 'shared' | 'public')
                }
              >
                <SelectTrigger id="visibility">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="private">Private</SelectItem>
                  <SelectItem value="shared">Shared</SelectItem>
                  <SelectItem value="public">Public</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Ingredients */}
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
              {ingredients.map((ing, index) => (
                <div
                  key={ing.id}
                  className="flex gap-2 items-start p-2 border rounded-md"
                >
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleMoveIngredient(ing.id, 'up')}
                      disabled={index === 0}
                    >
                      <ArrowUpIcon className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleMoveIngredient(ing.id, 'down')}
                      disabled={index === ingredients.length - 1}
                    >
                      <ArrowDownIcon className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="flex-1 grid grid-cols-3 gap-2">
                    <Input
                      placeholder="Amount"
                      value={ing.amount}
                      onChange={(e) =>
                        handleUpdateIngredient(ing.id, 'amount', e.target.value)
                      }
                    />
                    <Input
                      placeholder="Unit"
                      value={ing.unit}
                      onChange={(e) =>
                        handleUpdateIngredient(ing.id, 'unit', e.target.value)
                      }
                    />
                    <div className="flex gap-2">
                      <Input
                        placeholder="Name"
                        value={ing.name}
                        onChange={(e) =>
                          handleUpdateIngredient(ing.id, 'name', e.target.value)
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveIngredient(ing.id)}
                      >
                        <TrashIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Steps */}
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
                  key={step.id}
                  className="flex gap-2 items-start p-2 border rounded-md"
                >
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleMoveStep(step.id, 'up')}
                      disabled={index === 0}
                    >
                      <ArrowUpIcon className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleMoveStep(step.id, 'down')}
                      disabled={index === steps.length - 1}
                    >
                      <ArrowDownIcon className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="flex-1 flex gap-2">
                    <Textarea
                      placeholder={`Step ${index + 1}`}
                      value={step.content}
                      onChange={(e) =>
                        handleUpdateStep(step.id, e.target.value)
                      }
                      rows={2}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveStep(step.id)}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Notes */}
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
              {notes.map((note) => (
                <div
                  key={note.id}
                  className="flex gap-2 items-start p-2 border rounded-md"
                >
                  <Textarea
                    placeholder="Note"
                    value={note.content}
                    onChange={(e) => handleUpdateNote(note.id, e.target.value)}
                    rows={2}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemoveNote(note.id)}
                  >
                    <TrashIcon className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Metadata */}
          <div className="space-y-4">
            <Label>Recipe Details</Label>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="servings">Servings</Label>
                <Input
                  id="servings"
                  type="number"
                  min="1"
                  value={servings || ''}
                  onChange={(e) =>
                    setServings(
                      e.target.value ? parseInt(e.target.value) : undefined,
                    )
                  }
                  placeholder="4"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="prepTime">Prep Time (min)</Label>
                <Input
                  id="prepTime"
                  type="number"
                  min="0"
                  value={prepTime || ''}
                  onChange={(e) =>
                    setPrepTime(
                      e.target.value ? parseInt(e.target.value) : undefined,
                    )
                  }
                  placeholder="15"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cookTime">Cook Time (min)</Label>
                <Input
                  id="cookTime"
                  type="number"
                  min="0"
                  value={cookTime || ''}
                  onChange={(e) =>
                    setCookTime(
                      e.target.value ? parseInt(e.target.value) : undefined,
                    )
                  }
                  placeholder="30"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cuisine">Cuisine</Label>
              <Input
                id="cuisine"
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                placeholder="e.g., Italian, Mexican"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="difficulty">Difficulty</Label>
              <Input
                id="difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                placeholder="e.g., Easy, Medium, Hard"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="tags">Tags</Label>
              <div className="flex gap-2">
                <Input
                  id="tags"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="Add a tag and press Enter"
                />
                <Button type="button" variant="outline" onClick={handleAddTag}>
                  <PlusIcon className="h-4 w-4" />
                </Button>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {tags.map((tag) => (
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
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!title.trim() || isSubmitting}
          >
            {isSubmitting ? 'Creating...' : 'Create Recipe'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
