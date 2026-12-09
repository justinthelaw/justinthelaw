/**
 * GitHubProfile Component
 * Displays the configured description, or a live GitHub bio when omitted.
 */

import React, { useEffect, useState } from 'react';
import { fetchGitHubBio } from '@/services/github';
import { SITE_CONFIG } from '@/config/site';

interface GitHubProfileProps {
  description?: string;
}

export function GitHubProfile({ description }: GitHubProfileProps): React.ReactElement {
  const [bio, setBio] = useState<string>(SITE_CONFIG.githubBioFallback);

  useEffect(() => {
    if (description) {
      return;
    }

    let isCurrent = true;

    const loadBio = async (): Promise<void> => {
      const fetchedBio = await fetchGitHubBio(SITE_CONFIG.githubUsername);
      if (isCurrent) {
        setBio(fetchedBio);
      }
    };

    void loadBio();

    return () => {
      isCurrent = false;
    };
  }, [description]);

  return (
    <p
      className="page-intro"
      data-testid="github-bio"
    >
      {description || bio}
    </p>
  );
}
