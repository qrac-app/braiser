'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { PlusIcon, UsersIcon, XIcon } from 'lucide-react';
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar';

interface CollaboratorsListProps {
  recipeId: Id<'recipes'>;
}

export function CollaboratorsList({ recipeId }: CollaboratorsListProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<'editor' | 'viewer'>(
    'editor',
  );

  const collaborators = useQuery(api.collaboration.listCollaborators, {
    recipeId,
  });
  const addCollaborator = useMutation(api.collaboration.addCollaborator);
  const removeCollaborator = useMutation(api.collaboration.removeCollaborator);
  const updateCollaboratorRole = useMutation(
    api.collaboration.updateCollaboratorRole,
  );

  const [isProcessing, setIsProcessing] = useState(false);

  // Get all users for the add dialog (simplified - in real app, you'd search by email)
  // For now, we'll just use the userId directly

  const handleAddCollaborator = async () => {
    if (!selectedUserId || isProcessing) return;
    setIsProcessing(true);
    try {
      await addCollaborator({
        recipeId,
        userId: selectedUserId as Id<'users'>,
        role: selectedRole,
      });
      setIsDialogOpen(false);
      setSelectedUserId('');
    } catch (error) {
      console.error('Failed to add collaborator:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRemoveCollaborator = async (userId: Id<'users'>) => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      await removeCollaborator({ recipeId, userId });
    } catch (error) {
      console.error('Failed to remove collaborator:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpdateRole = async (
    userId: Id<'users'>,
    role: 'owner' | 'editor' | 'viewer',
  ) => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      await updateCollaboratorRole({ recipeId, userId, role });
    } catch (error) {
      console.error('Failed to update role:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  if (collaborators === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UsersIcon className="h-4 w-4" />
            Collaborators
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Loading...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle className="flex items-center gap-2">
            <UsersIcon className="h-4 w-4" />
            Collaborators
          </CardTitle>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <PlusIcon className="mr-1 h-3 w-3" />
                Add
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Collaborator</DialogTitle>
                <DialogDescription>
                  Add a user to collaborate on this recipe
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="userId">User ID</Label>
                  <Input
                    id="userId"
                    value={selectedUserId}
                    onChange={(e) => setSelectedUserId(e.target.value)}
                    placeholder="Enter user ID"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Note: In a real app, you'd search by email/name
                  </p>
                </div>
                <div>
                  <Label htmlFor="role">Role</Label>
                  <Select
                    value={selectedRole}
                    onValueChange={(value: 'editor' | 'viewer') =>
                      setSelectedRole(value)
                    }
                  >
                    <SelectTrigger id="role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="editor">Editor</SelectItem>
                      <SelectItem value="viewer">Viewer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  onClick={handleAddCollaborator}
                  disabled={!selectedUserId || isProcessing}
                  className="w-full"
                >
                  Add Collaborator
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {collaborators.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No collaborators yet. Add someone to collaborate on this recipe.
          </p>
        ) : (
          <div className="space-y-3">
            {collaborators.map((collab) => {
              // Derive display name: prefer name, fall back to email
              const displayName = collab.user.name || collab.user.email;

              // Compute initials: from name if present, otherwise from email local-part
              const initials = collab.user.name
                ? collab.user.name.slice(0, 2)
                : collab.user.email.split('@')[0].slice(0, 2);

              return (
                <div
                  key={collab.userId}
                  className="flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <Avatar>
                      <AvatarImage src={collab.user.avatar || undefined} />
                      <AvatarFallback>{initials.toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-medium text-sm">{displayName}</p>
                      <p className="text-xs text-muted-foreground">
                        {collab.user.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {collab.role === 'owner' ? (
                      <Badge>{collab.role}</Badge>
                    ) : (
                      <>
                        <Select
                          value={collab.role}
                          onValueChange={(
                            value: 'owner' | 'editor' | 'viewer',
                          ) => handleUpdateRole(collab.userId, value)}
                          disabled={isProcessing}
                        >
                          <SelectTrigger className="w-24">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="owner">Owner</SelectItem>
                            <SelectItem value="editor">Editor</SelectItem>
                            <SelectItem value="viewer">Viewer</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            handleRemoveCollaborator(collab.userId)
                          }
                          disabled={isProcessing}
                        >
                          <XIcon className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
