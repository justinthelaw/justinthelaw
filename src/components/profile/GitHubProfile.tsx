/**
 * GitHubProfile Component
 * Displays the live GitHub bio and keeps a saved fallback.
 */

import React, { useEffect, useState } from 'react';
import { fetchGitHubBio } from '@/services/github';
import { SITE_CONFIG } from '@/config/site';

export function GitHubProfile(): React.ReactElement {
  const [bio, setBio] = useState<string>(SITE_CONFIG.githubBioFallback);

  useEffect(() => {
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
  }, []);

  return (
    <p
      className="page-intro"
      data-testid="github-bio"
    >
      {bio}
    </p>
  );
}
